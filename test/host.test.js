"use strict"

const { test } = require("node:test")
const assert = require("node:assert/strict")
const charset = require("../lib/charset.js")
const palette = require("../lib/palette.js")
const { Plotter } = require("../lib/plotter.js")
const { ColumnTracker } = require("../lib/host.js")
const { keycodeOf } = require("../lib/keycodes.js")

test("code page", () => {
    const all = Array.from({ length: 256 }, (_, i) => charset.glyph(i))
    assert.ok(all.every(it => typeof it === "string" && charset.charWidth(it) === 1))
    assert.deepEqual([1, 65, 127, 128, 179, 219, 227, 250].map(charset.glyph), [..."☺A⌂Ç│█π·"])
    assert.deepEqual([10, 27, 65, 250, 0xD55C].map(charset.chr), ["\n", "\x1b", "A", "·", "한"])
})

test("palette", () => {
    // taken from the table in the manual
    const table = { 0: "000", 4: "00F", 43: "30B", 64: "39F", 129: "92F", 200: "F00", 239: "FFF", 241: "111", 254: "EEE" }
    for (const [index, hex] of Object.entries(table))
        assert.deepEqual(palette.rgb(index), [...hex].map(it => parseInt(it + it, 16)))
    assert.equal(palette.sgr(200, false, 24), "\x1b[38;2;255;0;0m")
    assert.equal(palette.sgr(200, true, 8), "\x1b[48;5;196m")
    assert.equal(palette.sgr(200, false, 4), "\x1b[31m")
    assert.equal(palette.sgr(200, false, 1), "")
    assert.equal(palette.sgr(255, true, 24), "\x1b[49m")
})

test("plotter", () => {
    const cells = []
    const plotter = new Plotter((...args) => cells.push(args))
    plotter.plot(0, 0, 200)
    plotter.plot(1, 1, 200) // same dot
    plotter.plot(559, 447, 7)
    plotter.plot(-1, 0, 7)
    plotter.plot(560, 0, 7)
    plotter.plot(0, 0, 255)
    plotter.clear()
    assert.deepEqual(cells, [[0, 0, "\u2801", 200], [31, 79, "\u2880", 7], [0, 0, " ", 200], [31, 79, " ", 7]])
})

test("column tracker", () => {
    const column = text => { const t = new ColumnTracker(); t.feed(text); return t.column }
    assert.equal(column("NAME? "), 6)
    assert.equal(column("A\nBC"), 2)
    assert.equal(column("한\tA"), 9)
    assert.equal(column("\x1b[38;2;1;2;3mAB\x1b[0m"), 2)
    assert.equal(column("AB\x1b[5;10HC"), 10)
})

test("keycodes", () => {
    const table = { a: 29, z: 54, 1: 8, 9: 16, up: 19, right: 22, return: 66, f1: 244, f11: 254 }
    for (const [name, code] of Object.entries(table)) assert.equal(keycodeOf(undefined, { name }), code)
    assert.equal(keycodeOf(",", {}), 55)
    assert.equal(keycodeOf("한", {}), undefined)
})
