"use strict"

const { test } = require("node:test")
const assert = require("node:assert/strict")
const { LineEditor } = require("../lib/line-editor.js")
const { charWidth } = require("../lib/charset.js")

// Just enough of a terminal to run the editor. Second half of a wide character is an empty string.
class Screen {
    constructor(width, height) {
        this.width = width
        this.rows = Array.from({ length: height }, () => Array(width).fill(" "))
        this.y = this.x = 0
        this.wrapPending = false
    }

    lineFeed() {
        if (this.y < this.rows.length - 1) this.y++
        else {
            this.rows.shift()
            this.rows.push(Array(this.width).fill(" "))
        }
    }

    write(text) {
        for (const [token, count, command] of text.matchAll(/\x1b\[(\d*)([A-Z])|[^]/gu)) {
            const n = Number(count || 1)
            if (command === "A") this.y = Math.max(0, this.y - n)
            else if (command === "B") this.y = Math.min(this.rows.length - 1, this.y + n)
            else if (command === "C") this.x = Math.min(this.width - 1, this.x + n)
            else if (command !== undefined) throw Error("Unexpected sequence " + JSON.stringify(token))
            else if (token === "\r") this.x = 0
            else if (token === "\n") { this.x = 0; this.lineFeed() }
            else {
                const w = charWidth(token)
                if (this.wrapPending || this.x + w > this.width) { this.x = 0; this.lineFeed() }
                this.rows[this.y][this.x] = token
                if (w === 2) this.rows[this.y][this.x + 1] = ""
                this.wrapPending = (this.x + w === this.width)
                this.x = Math.min(this.width - 1, this.x + w)
                continue
            }
            this.wrapPending = false
        }
    }

    toString() { return this.rows.map(row => row.join("").trimEnd()).join("\n").trimEnd() }
}

const KEYS = ["left", "right", "home", "end", "backspace", "delete", "up", "down"].map(name => [undefined, { name }])
    .concat(["u", "k", "w"].map(name => [undefined, { name, ctrl: true }]))
const type = (editor, text) => Array.from(text).map(it => editor.keypress(it, {})).at(-1)

test("typing, moving and deleting", () => {
    const editor = new LineEditor({ write() {} })
    type(editor, "10 PRNT 1x")
    editor.keypress(undefined, { name: "backspace" })
    for (let k = 0; k < 4; k++) editor.keypress(undefined, { name: "left" })
    type(editor, "I")
    assert.deepEqual(editor.keypress("\r", { name: "return" }), { line: "10 PRINT 1" })
})

test("Ctrl-D ends the input only when there's nothing typed", () => {
    const editor = new LineEditor({ write() {} })
    type(editor, "a")
    editor.keypress(undefined, { name: "home" })
    assert.equal(editor.keypress("\x04", { name: "d", ctrl: true }), undefined)
    assert.deepEqual(editor.keypress("\x04", { name: "d", ctrl: true }), { eof: true })
})

test("history keeps the line being typed", () => {
    const editor = new LineEditor({ write() {}, history: ["LIST", "RUN"] })
    const press = name => { editor.keypress(undefined, { name }); return editor.chars.join("") }
    type(editor, "NE")
    assert.deepEqual(["up", "up", "up", "down", "down", "down"].map(press), ["RUN", "LIST", "LIST", "RUN", "NE", "NE"])
})

test("screen always shows what's typed, and nothing else gets touched", () => {
    let seed = 1
    const random = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7FFFFFFF; return (seed >> 8) % n }

    for (let round = 0; round < 300; round++) {
        const width = 7 + random(8)
        const prompt = "?".repeat(random(width))
        const screen = new Screen(width, 40)
        screen.write(prompt)
        const editor = new LineEditor({
            write: text => screen.write(text), getWidth: () => width, column: prompt.length, history: ["A", "한글".repeat(6)]
        })
        for (let step = 0; step < 60; step++) {
            if (random(3) > 0) type(editor, "abc 한é"[random(6)])
            else editor.keypress(...KEYS[random(KEYS.length)])

            const expected = new Screen(width, 40)
            expected.write(prompt + editor.chars.join(""))
            assert.equal(String(screen), String(expected), `round ${round}, step ${step}`)
            const offset = editor.offsetOf(editor.cursor)
            assert.deepEqual([screen.y, screen.x], [Math.floor(offset / width), offset % width], `round ${round}, step ${step}`)
        }
    }
})
