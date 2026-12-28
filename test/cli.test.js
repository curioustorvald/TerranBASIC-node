"use strict"

const { describe, test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { run, runProgram, tempDir } = require("./helpers.js")
const { version } = require("../package.json")

describe("command line", { concurrency: 4 }, () => {
    test("--version and --help", async () => {
        assert.equal((await run(["--version"])).stdout, version + "\n")
        assert.match((await run(["--help"])).stdout, /^Usage: terranbasic/)
    })

    test("bad usage", async () => {
        for (const args of [["--nope"], ["a.bas", "b.bas"]]) {
            const result = await run(args)
            assert.equal(result.code, 2)
            assert.match(result.stderr, /Usage/)
        }
    })

    test("missing program", async () => {
        const result = await run(["does-not-exist.bas"])
        assert.deepEqual(result, { code: 1, stdout: "", stderr: "Error: No such file: does-not-exist.bas\n" })
    })

    test("errors go to stderr, without the guts of the interpreter", async (t) => {
        const result = await runProgram(t, '10 PRINT "A"\n20 PRINT 5 5\n')
        assert.equal(result.code, 1)
        assert.match(result.stderr, /^Error: Statement cannot be parsed in 20: .*\n$/)
    })

    test("INPUT reads from a pipe", async (t) => {
        const result = await runProgram(t, "10 INPUT A:INPUT B\n20 PRINT(A+B)\n", { input: "40\r\n2" })
        assert.deepEqual(result, { code: 0, stdout: "? ? 42\n", stderr: "" })
    })

    test("INPUT past the end of a pipe is an error", async (t) => {
        const result = await runProgram(t, "10 INPUT A\n20 GOTO 10\n", { input: "1\n" })
        assert.equal(result.code, 1)
        assert.match(result.stderr, /Input past end/)
    })

    test("deep recursion", async (t) => {
        const result = await runProgram(t, "10 DEFUN S(N)=IF N==0 THEN 0 ELSE 1+S(N-1)\n20 PRINT S(5000)\n")
        assert.deepEqual(result, { code: 0, stdout: "5000\n", stderr: "" })
    })

    test("infinite recursion", async (t) => {
        const result = await runProgram(t, "10 F=[N]~>IF N==0 THEN 1 ELSE F(N+1)\n20 PRINT F(1)\n")
        assert.deepEqual(result, { code: 1, stdout: "", stderr: "Error: Stack overflow in 20\n" })
    })

    test("error inside of a recursion is reported once", async (t) => {
        const result = await runProgram(t, "10 F=[N]~>IF N==0 THEN NOPE ELSE F(N-1)\n20 PRINT F(100)\n")
        assert.equal(result.code, 1)
        assert.ok(result.stderr.length < 200, result.stderr)
    })

    test("PEEK and POKE", async (t) => {
        const result = await runProgram(t, '10 POKE(100,300):PRINT(PEEK(100);" ";PEEK(101);" ";PEEK(-67))\n20 POKE(8388608,1)\n')
        assert.equal(result.stdout, "44 0 128\n")
        assert.match(result.stderr, /Illegal access/)
    })

    test("no escape sequences unless it's a terminal", async (t) => {
        const result = await runProgram(t, '10 CLS:TEXTFORE(200):GOTOYX(1,1):PLOT(1,1,1):CLPX:PRINT "A"\n')
        assert.deepEqual(result, { code: 0, stdout: "A\n", stderr: "" })
    })

    test("Ctrl-C breaks the program", { skip: process.platform === "win32" }, async (t) => {
        const result = await runProgram(t, '10 PRINT "A"\n20 GOTO 20\n', {
            input: null,
            onSpawn: child => child.stdout.once("data", () => child.kill("SIGINT"))
        })
        assert.deepEqual(result, { code: 130, stdout: "A\nBreak in 20\n", stderr: "" })
    })
})

describe("editor", { concurrency: 4 }, () => {
    test("SAVE, CATALOG and LOAD", async (t) => {
        const cwd = tempDir(t)
        const result = await run([], { cwd, input: '10 PRINT "é"\nSAVE "my prog"\nCATALOG\nNEW\nLOAD my prog\nLIST\nRUN\n' })
        assert.deepEqual(result, { code: 0, stdout: 'my prog.bas\n 10 PRINT "é"\né\n', stderr: "" })
        assert.equal(fs.readFileSync(path.join(cwd, "my prog.bas"), "utf8"), '10 PRINT "é"\n')
    })

    test("LOAD asks before throwing the program away, every time", async (t) => {
        const cwd = tempDir(t)
        fs.writeFileSync(path.join(cwd, "a.bas"), "10 PRINT 1\n")
        const { stdout } = await run([], { cwd, input: "20 PRINT 2\nLOAD nope\nYES\nLOAD a\nLIST\nYES\nLIST\n" })
        const question = "Unsaved program will be lost, are you sure? (type 'yes' to confirm)\n"
        assert.equal(stdout, question + "Error: No such file: nope\n" + question + " 20 PRINT 2\n 10 PRINT 1\n")
    })

    test("loads CRLF, shebang and files made on the TSVM", async (t) => {
        const source = Buffer.from('#!/usr/bin/env terranbasic\r\n10 PRINT "A"\r\n\r\n20 PRINT "\xB3"\r\n', "latin1")
        assert.equal((await runProgram(t, source)).stdout, "A\n│\n")
    })

    test("a file that fails to load leaves the program alone", async (t) => {
        const cwd = tempDir(t)
        fs.writeFileSync(path.join(cwd, "bad.bas"), "10 PRINT 1\nPRINT 2\n")
        const { stdout } = await run([], { cwd, input: "20 PRINT 3\nLOAD bad\nYES\nLIST\n" })
        assert.match(stdout, /line without a line number: PRINT 2\n 20 PRINT 3\n$/)
    })
})
