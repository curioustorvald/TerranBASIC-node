"use strict"

const { spawn } = require("node:child_process")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")

const BIN = path.join(__dirname, "..", "bin", "terranbasic.js")

// Runs the interpreter and returns {code, stdout, stderr}. onSpawn gets the child process.
function run(args, { input = "", cwd, env, onSpawn } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [BIN, ...args], { cwd, env: { ...process.env, ...env }, timeout: 30000 })
        const result = { stdout: "", stderr: "" }
        for (const name of ["stdout", "stderr"])
            child[name].setEncoding("utf8").on("data", text => { result[name] += text })
        child.on("error", reject)
        child.on("close", code => resolve({ code, ...result }))
        if (onSpawn) onSpawn(child)
        if (input !== null) child.stdin.end(input)
    })
}

function tempDir(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "terranbasic-"))
    t.after(() => fs.rmSync(dir, { recursive: true }))
    return dir
}

// Writes the program to a temporary file and runs it
function runProgram(t, source, options) {
    const file = path.join(tempDir(t), "program.bas")
    fs.writeFileSync(file, source)
    return run([file], options)
}

module.exports = { run, runProgram, tempDir }
