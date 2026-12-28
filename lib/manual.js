"use strict"

const http = require("node:http")
const path = require("node:path")
const fs = require("node:fs")
const { spawn } = require("node:child_process")

const MANUAL = path.join(__dirname, "..", "doc", "tbasman.pdf")
const LAUNCH_TIMEOUT = 1500 // milliseconds
const LOAD_TIMEOUT = 10000

// @return [command, ...arguments] that opens the URL that follows in a web browser
function browserCommand(platform = process.platform, env = process.env) {
    if (env.BROWSER) return env.BROWSER.trim().split(/\s+/)
    if (platform === "darwin") return ["open"]
    if (platform === "win32") return ["rundll32", "url.dll,FileProtocolHandler"]
    return ["xdg-open"]
}

// @return promise of false if the browser is known to have failed to start
function launchBrowser(url) {
    return new Promise(resolve => {
        const [command, ...args] = browserCommand()
        const child = spawn(command, [...args, url], { detached: true, stdio: "ignore" })
        child.on("error", () => resolve(false))
        child.on("exit", code => resolve(code === 0))
        child.unref()
        setTimeout(resolve, LAUNCH_TIMEOUT, true) // still running: must be the browser itself
    })
}

/**
 * Shows the manual on a web browser.
 *
 * Opening the PDF file itself would bring up whatever is associated with PDFs, which often is not a browser. A web
 * address always goes to the browser, so the manual gets served from this computer, to this computer only.
 */
class Manual {
    constructor() {
        this.url = undefined
        this.loaded = new Promise(resolve => { this.onLoaded = resolve })
    }

    async serve() {
        if (this.url !== undefined) return
        const pdf = fs.readFileSync(MANUAL)
        const server = http.createServer((request, response) => {
            if (request.url !== "/tbasman.pdf" || !["GET", "HEAD"].includes(request.method)) {
                response.writeHead(404).end()
                return
            }
            response.writeHead(200, { "Content-Type": "application/pdf", "Content-Length": pdf.length })
            if (request.method === "GET") response.on("finish", this.onLoaded)
            response.end(request.method === "GET" ? pdf : undefined)
        })
        await new Promise((resolve, reject) => {
            server.on("error", reject)
            server.listen(0, "127.0.0.1", resolve)
        })
        this.url = `http://127.0.0.1:${server.address().port}/tbasman.pdf`
    }

    // @return promise of the text to show to the user
    async open() {
        try {
            await this.serve()
            this.launched = await launchBrowser(this.url)
        }
        catch (_) {
            this.launched = false
        }
        return this.launched
            ? `Opening the manual on your web browser: ${this.url}`
            : `Could not open a web browser. The manual is at ${MANUAL}`
    }

    // Waits until the browser had a chance to load the manual, as it won't be available once we quit
    async settle() {
        if (this.launched) await Promise.race([this.loaded, new Promise(resolve => setTimeout(resolve, LOAD_TIMEOUT))])
    }
}

module.exports = { Manual, browserCommand }
