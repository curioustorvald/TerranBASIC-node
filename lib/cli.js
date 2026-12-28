"use strict"

const path = require("node:path")
const { parseArgs } = require("node:util")
const { Worker, MessageChannel } = require("node:worker_threads")
const CH = require("./channel.js")
const { TerminalInput, LineInput } = require("./input.js")
const { keycodeOf } = require("./keycodes.js")
const { Manual } = require("./manual.js")
const { version } = require("../package.json")

const USAGE = `Usage: terranbasic [options] [program.bas]

Runs the program and quits. Without a program, starts the editor.

Options:
  -i, --interactive   start the editor after running the program
      --debug         print internal error details to stderr
  -h, --help          show this help
  -v, --version       show the version`

const STACK_SIZE_MB = 64 // recursion is the bread and butter of the language
const KEY_HOLD_TIME = 150 // milliseconds; terminals do not tell when a key is released
const EXIT_BREAK = 130 // 128 + SIGINT, as shells do

function parseCommandLine(argv) {
    const { values, positionals } = parseArgs({
        args: argv,
        allowPositionals: true,
        options: {
            interactive: { type: "boolean", short: "i" },
            debug: { type: "boolean" },
            help: { type: "boolean", short: "h" },
            version: { type: "boolean", short: "v" }
        }
    })
    if (positionals.length > 1) throw Error("Only one program can be given")
    return { ...values, program: positionals[0] }
}

function run({ program, interactive, debug }) {
    const { stdin, stdout, stderr } = process
    const shared = new Int32Array(new SharedArrayBuffer(CH.LENGTH * 4))
    const { port1: port, port2: workerPort } = new MessageChannel()
    const manual = new Manual()

    const updateSize = () => {
        Atomics.store(shared, CH.COLUMNS, stdout.columns || 80)
        Atomics.store(shared, CH.ROWS, stdout.rows || 24)
    }
    updateSize()
    stdout.on("resize", updateSize)

    // Breaking out of a program is up to the interpreter. When it's stuck at something which can't be interrupted,
    // quit, but not without a warning as there may be an unsaved program.
    let ignoredBreaks = 0
    const onBreak = () => {
        if (Atomics.exchange(shared, CH.BREAK, 1) === 0) ignoredBreaks = 0
        else if (++ignoredBreaks === 1)
            stderr.write("\nStill busy. Press Ctrl-C again to quit, unsaved program will be lost\n")
        else quit(EXIT_BREAK)
    }

    const keyTimers = []
    const onKey = (string, key) => {
        const keycode = keycodeOf(string, key)
        if (keycode === undefined) return
        const slots = Array.from({ length: CH.KEYS_LENGTH }, (_, i) => Atomics.load(shared, CH.KEYS + i))
        const slot = slots.includes(keycode) ? slots.indexOf(keycode) : slots.indexOf(0)
        if (slot < 0) return
        Atomics.store(shared, CH.KEYS + slot, keycode)
        clearTimeout(keyTimers[slot])
        keyTimers[slot] = setTimeout(() => Atomics.store(shared, CH.KEYS + slot, 0), KEY_HOLD_TIME)
    }

    const isTerminal = Boolean(stdin.isTTY && stdout.isTTY)
    const input = new (isTerminal ? TerminalInput : LineInput)({ stdin, stdout, onBreak, onKey })

    if (interactive) input.open()

    const quit = (code) => {
        input.close()
        if (isTerminal) stdout.write("\x1b[0m")
        // the callback is called once everything before it has been written
        stdout.write("", () => stderr.write("", () => process.exit(code)))
    }

    const reply = (message) => {
        port.postMessage(message)
        Atomics.store(shared, CH.REPLY, 1)
        Atomics.notify(shared, CH.REPLY)
    }

    const handlers = {
        write: ({ stream, text }) => process[stream].write(text, () => {
            Atomics.sub(shared, CH.PENDING, 1)
            Atomics.notify(shared, CH.PENDING)
        }),
        read: async (request) => {
            const result = await input.read(request)
            if (result.interrupted && !request.isCommand) Atomics.store(shared, CH.BREAK, 1)
            reply(result)
        },
        pollkeys: () => {
            input.pollKeys()
            reply()
        },
        manual: async () => reply(await manual.open()),
        exit: async ({ code }) => {
            input.close()
            finished = true
            await manual.settle()
            quit(code)
        }
    }
    let finished = false

    process.on("SIGINT", () => {
        if (finished) quit(EXIT_BREAK)
        else if (!input.interrupt()) (input instanceof LineInput && input.reading) ? quit(EXIT_BREAK) : onBreak()
    })
    for (const stream of [stdout, stderr])
        stream.on("error", e => process.exit(e.code === "EPIPE" ? 0 : 1)) // reader's gone, e.g. piped to `head`

    port.on("message", message => handlers[message.type](message))
    const worker = new Worker(path.join(__dirname, "worker.js"), {
        workerData: {
            port: workerPort,
            shared,
            hostOptions: { isTTY: Boolean(stdout.isTTY), colourDepth: stdout.isTTY ? stdout.getColorDepth() : 1, debug },
            options: { program, interactive }
        },
        transferList: [workerPort],
        resourceLimits: { stackSizeMb: STACK_SIZE_MB }
    })
    worker.on("error", e => {
        stderr.write(`terranbasic: ${e.stack || e}\n`)
        quit(1)
    })
}

function main(argv) {
    let options
    try {
        options = parseCommandLine(argv)
    }
    catch (e) {
        console.error(`terranbasic: ${e.message}\n\n${USAGE}`)
        process.exitCode = 2
        return
    }

    if (options.help) console.log(USAGE)
    else if (options.version) console.log(version)
    else run({
        ...options,
        // greetings and prompts are for humans only
        interactive: options.interactive || (options.program === undefined && process.stdin.isTTY)
    })
}

module.exports = { main, parseCommandLine }
