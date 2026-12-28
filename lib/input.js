"use strict"

const readline = require("node:readline")
const { StringDecoder } = require("node:string_decoder")
const { LineEditor } = require("./line-editor.js")

/*
 * Both classes have the same interface:
 *   read({column, isCommand})  promise of {line}, {interrupted: true} or {eof: true}
 *   interrupt()                call when SIGINT is received; returns true if it was read() that got interrupted
 *   pollKeys()                 call when the program wants to know which keys are being held down
 *   close()
 */

// Input from a terminal, one key at a time
class TerminalInput {
    /**
     * @param onBreak called when the user hits Ctrl-C while nothing is being read
     * @param onKey called with (string, key) for the keys hit after pollKeys()
     */
    constructor({ stdin, stdout, onBreak, onKey }) {
        Object.assign(this, { stdin, stdout, onBreak, onKey })
        this.history = []
        this.typedAhead = [] // keys hit while nothing was being read
        this.reading = undefined
        this.polling = false
        this.opened = false
        this.afterReturn = false
    }

    // Until this gets called, the terminal is left alone so that programs that don't ask for input can run in background
    open() {
        if (this.opened) return
        this.opened = true
        readline.emitKeypressEvents(this.stdin)
        this.stdin.setRawMode(true)
        this.stdin.on("keypress", (string, key) => this.keypress(string, key))
        this.stdin.resume()
    }

    close() {
        if (!this.opened) return
        this.stdin.setRawMode(false)
        this.stdin.pause()
    }

    read({ column, isCommand }) {
        this.open()
        this.polling = false
        return new Promise(resolve => {
            const editor = new LineEditor({
                write: text => this.stdout.write(text),
                getWidth: () => this.stdout.columns || 80,
                history: isCommand ? this.history : [],
                column
            })
            this.reading = { editor, isCommand, resolve }
            while (this.reading && this.typedAhead.length > 0) this.keypress(...this.typedAhead.shift())
        })
    }

    finish(result) {
        const { isCommand, resolve } = this.reading
        this.reading = undefined
        if (isCommand && result.line?.trim() && result.line !== this.history.at(-1)) this.history.push(result.line)
        resolve(result)
    }

    interrupt() {
        if (!this.reading) return false
        this.finish(this.reading.editor.finish({ interrupted: true }))
        return true
    }

    pollKeys() {
        this.open()
        this.polling = true
    }

    keypress(string, key) {
        if (key.ctrl && key.name === "c") {
            this.typedAhead = []
            if (!this.interrupt()) this.onBreak()
        }
        else if (key.ctrl && key.name === "z" && process.platform !== "win32") {
            process.once("SIGCONT", () => {
                this.stdin.setRawMode(true)
                this.reading?.editor.redraw()
            })
            this.stdin.setRawMode(false)
            process.kill(process.pid, "SIGTSTP")
        }
        else if (this.reading) {
            const isSecondHalfOfCRLF = this.afterReturn && key.name === "enter"
            this.afterReturn = (key.name === "return")
            if (isSecondHalfOfCRLF) return
            const result = this.reading.editor.keypress(string, key)
            if (result) this.finish(result)
        }
        else if (this.polling) this.onKey(string, key)
        else this.typedAhead.push([string, key])
    }
}

// Input from anything else, one line at a time
class LineInput {
    constructor({ stdin }) {
        this.stdin = stdin
        this.buffer = ""
        this.ended = false
        this.reading = undefined
        this.opened = false
    }

    open() {
        if (this.opened) return
        this.opened = true
        const decoder = new StringDecoder("utf8")
        const end = () => { this.ended = true; this.serve() }
        this.stdin.on("data", chunk => { this.buffer += decoder.write(chunk); this.serve() })
        this.stdin.on("end", end)
        this.stdin.on("error", end)
    }

    close() {
        if (this.opened) this.stdin.pause()
    }

    read({ isCommand }) {
        this.open()
        return new Promise(resolve => {
            this.reading = { isCommand, resolve }
            this.stdin.resume()
            this.serve()
        })
    }

    serve() {
        if (!this.reading) return

        const newline = this.buffer.indexOf("\n")
        let result
        if (newline >= 0) {
            result = { line: this.buffer.slice(0, newline).replace(/\r$/, "") }
            this.buffer = this.buffer.slice(newline + 1)
        }
        else if (this.ended) {
            result = this.buffer ? { line: this.buffer } : { eof: true }
            this.buffer = ""
        }
        else return

        this.finish(result)
    }

    finish(result) {
        const { resolve } = this.reading
        this.reading = undefined
        this.stdin.pause()
        resolve(result)
    }

    interrupt() {
        // there's no prompt to go back to
        if (!this.reading || this.reading.isCommand) return false
        this.finish({ interrupted: true })
        return true
    }

    pollKeys() {}
}

module.exports = { TerminalInput, LineInput }
