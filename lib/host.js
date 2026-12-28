"use strict"

const { receiveMessageOnPort } = require("node:worker_threads")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const CH = require("./channel.js")
const charset = require("./charset.js")
const palette = require("./palette.js")
const { Plotter } = require("./plotter.js")

const MEMORY_SIZE = 8192 * 1024 // user space of the TSVM

// Keeps track of the column the cursor is on, which the line editor needs to know
class ColumnTracker {
    constructor() { this.column = 0 }

    feed(text) {
        for (const [token, params, command] of text.matchAll(/\x1b\[([0-9;?]*)([@-~])|[^]/gu)) {
            if (command !== undefined) {
                const args = params.split(";")
                if (command === "H") this.column = (args[1] || 1) - 1
                else if (command === "G") this.column = (args[0] || 1) - 1
                else if (command === "C") this.column += (args[0] || 1) * 1
                else if (command === "D") this.column = Math.max(0, this.column - (args[0] || 1))
            }
            else if (token === "\n" || token === "\r") this.column = 0
            else if (token === "\t") this.column = (this.column | 7) + 1
            else if (token === "\b") this.column = Math.max(0, this.column - 1)
            else this.column += charset.charWidth(token)
        }
    }
}

/**
 * Creates the stand-in for the TSVM: same functions, but backed by the terminal and the file system.
 *
 * @param port MessagePort to the main thread
 * @param shared Int32Array shared with the main thread, see channel.js
 * @param options {isTTY: true if stdout is a terminal, colourDepth: in bits, debug: true to print serial.printerr}
 */
function createHost(port, shared, options) {
    const tracker = new ColumnTracker()
    let memory = undefined
    let pollingKeys = false

    function write(text, stream) {
        let pending
        while ((pending = Atomics.load(shared, CH.PENDING)) >= CH.MAX_PENDING)
            Atomics.wait(shared, CH.PENDING, pending)
        Atomics.add(shared, CH.PENDING, 1)
        port.postMessage({ type: "write", stream, text })
    }

    // sends the message to the main thread then blocks until it's been answered
    function request(message) {
        Atomics.store(shared, CH.REPLY, 0)
        port.postMessage(message)
        Atomics.wait(shared, CH.REPLY, 0)
        return receiveMessageOnPort(port).message
    }

    function readLine(isCommand) {
        pollingKeys = false
        const reply = request({ type: "read", isCommand, column: tracker.column })
        tracker.column = 0
        return reply
    }

    function print(s) {
        const text = String(s)
        if (text.length === 0) return
        tracker.feed(text)
        write(text, "stdout")
    }

    function println(s) {
        print((s === undefined) ? "\n" : s + "\n")
    }

    // for the things that only make sense on a terminal
    function control(sequence) {
        if (options.isTTY) print(sequence)
    }

    const plotter = new Plotter((row, col, char, colour) => {
        if (row >= Atomics.load(shared, CH.ROWS) || col >= Atomics.load(shared, CH.COLUMNS)) return
        // the cursor and its colour get saved and restored, so there's no need for the tracker to know about this
        if (options.isTTY)
            write(`\x1b7\x1b[${row + 1};${col + 1}H${palette.sgr(colour, false, options.colourDepth)}${char}\x1b8`, "stdout")
    })

    const sys = {
        maxmem: () => MEMORY_SIZE,
        // Negative addresses are for the hardware of the TSVM. Ones not listed here read as zero.
        peek: (addr) => {
            addr = Math.trunc(addr)
            if (addr >= MEMORY_SIZE) throw Error("Illegal access to memory address "+addr)
            if (addr >= 0) return memory ? memory[addr] : 0
            if (addr <= -41 && addr >= -48) {
                if (!pollingKeys) {
                    pollingKeys = true
                    request({ type: "pollkeys" })
                }
                return Atomics.load(shared, CH.KEYS - 41 - addr)
            }
            if (addr <= -65 && addr >= -68) return (MEMORY_SIZE >> ((-65 - addr) * 8)) & 255
            return 0
        },
        poke: (addr, byte) => {
            addr = Math.trunc(addr)
            if (addr >= MEMORY_SIZE) throw Error("Illegal access to memory address "+addr)
            if (addr < 0) return
            if (memory === undefined) memory = new Uint8Array(MEMORY_SIZE)
            memory[addr] = byte
        },
        // @return the line typed by the user. If it was interrupted by Ctrl-C, the break is left pending.
        read: () => {
            if (con.breakpending()) return ""
            const reply = readLine(false)
            if (reply.line !== undefined) return reply.line
            if (reply.interrupted) return ""
            throw Error("Input past end")
        },
        // @return the line typed by the user; undefined if there are no more
        readcommand: () => {
            const reply = readLine(true)
            Atomics.store(shared, CH.BREAK, 0)
            return reply.interrupted ? "" : reply.line
        }
    }

    const con = {
        chr: charset.chr,
        addch: (code) => print(charset.glyph(code)),
        clear: () => {
            plotter.reset()
            control("\x1b[2J\x1b[H")
        },
        move: (y, x) => control(`\x1b[${Math.max(1, y | 0)};${Math.max(1, x | 0)}H`),
        color_fore: (index) => print(palette.sgr(index, false, options.colourDepth)),
        color_back: (index) => print(palette.sgr(index, true, options.colourDepth)),
        breakpending: () => Atomics.load(shared, CH.BREAK) !== 0,
        hitterminate: () => Atomics.exchange(shared, CH.BREAK, 0) !== 0,
        resetkeybuf: () => { pollingKeys = false }
    }

    const graphics = {
        plotPixel: (x, y, colour) => plotter.plot(x, y, colour),
        clearPixels: () => plotter.clear()
    }

    const noDevice = () => { throw Error("Device not connected") }
    const com = { sendMessage: noDevice, pullMessage: noDevice, getStatusCode: noDevice }

    const serial = {
        println: (s) => write(s + "\n", "stderr"),
        printerr: (s) => { if (options.debug) write(s + "\n", "stderr") }
    }

    const resolvePath = (name) => name.replace(/^~(?=$|[/\\])/, () => os.homedir())
    const undefinedIfMissing = (action) => {
        try {
            return action()
        }
        catch (e) {
            if (["ENOENT", "ENOTDIR", "EISDIR"].includes(e.code)) return undefined
            throw e
        }
    }
    const files = {
        // @return contents of the file, undefined if there's no such file
        read: (name) => undefinedIfMissing(() => charset.decode(fs.readFileSync(resolvePath(name)))),
        write: (name, text) => fs.writeFileSync(resolvePath(name), text),
        // @return names of the files in the directory, undefined if there's no such directory
        list: (name) => undefinedIfMissing(() =>
            fs.readdirSync(resolvePath(name), { withFileTypes: true })
                .filter(it => !it.name.startsWith("."))
                .map(it => it.name + (it.isDirectory() ? path.sep : ""))
                .sort())
    }

    return {
        sys, con, com, graphics, serial, files, print, println,
        printerrln: (s) => write(s + "\n", "stderr"),
        openManual: () => request({ type: "manual" })
    }
}

module.exports = { createHost, ColumnTracker }
