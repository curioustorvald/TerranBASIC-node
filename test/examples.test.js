"use strict"

// The expected outputs were made with the original interpreter (src/basic.js of TerranBASIC), not with this one.
// writermonad.bas has never worked: what matters is that it fails the same way.
// plotter.txt is the exception: characters past ASCII were converted from the code page to Unicode.

const { describe, test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { run } = require("./helpers.js")

const EXPECTED = path.join(__dirname, "expected")

describe("examples", { concurrency: 4 }, () => {
    for (const file of fs.readdirSync(EXPECTED)) {
        const name = path.basename(file, ".txt")
        test(name, async () => {
            const result = await run([path.join(__dirname, "..", "examples", name + ".bas")])
            assert.equal(result.stdout + result.stderr, fs.readFileSync(path.join(EXPECTED, file), "utf8"))
            assert.equal(result.code, result.stderr ? 1 : 0)
        })
    }
})
