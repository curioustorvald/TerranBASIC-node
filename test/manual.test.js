"use strict"

const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const { run, tempDir } = require("./helpers.js")
const { browserCommand } = require("../lib/manual.js")

const ROOT = path.join(__dirname, "..")

test("MANUAL opens tbasman.pdf on the web browser", async (t) => {
    const out = path.join(tempDir(t), "out.json")
    // the editor quits right after the command, which must not happen before the browser is done loading
    const result = await run([], { cwd: ROOT, input: "MANUAL\n", env: { BROWSER: "node test/fixtures/browser.js", OUT: out } })
    assert.equal(result.code, 0)

    const { url, status, type, body } = JSON.parse(fs.readFileSync(out, "utf8"))
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/tbasman\.pdf$/)
    assert.ok(result.stdout.includes(url))
    assert.equal(status, 200)
    assert.equal(type, "application/pdf")
    assert.ok(Buffer.from(body, "base64").equals(fs.readFileSync(path.join(ROOT, "doc", "tbasman.pdf"))))
})

test("MANUAL tells where the manual is if there's no browser", async () => {
    const result = await run([], { input: "manual\n", env: { BROWSER: "/does/not/exist" } })
    assert.match(result.stdout, /^Could not open a web browser\. The manual is at .*tbasman\.pdf\n$/)
    assert.equal(result.code, 0)
})

test("browser for the platform", () => {
    assert.deepEqual(browserCommand("linux", {}), ["xdg-open"])
    assert.deepEqual(browserCommand("darwin", {}), ["open"])
    assert.deepEqual(browserCommand("win32", {}), ["rundll32", "url.dll,FileProtocolHandler"])
    assert.deepEqual(browserCommand("linux", { BROWSER: "firefox --private-window" }), ["firefox", "--private-window"])
})
