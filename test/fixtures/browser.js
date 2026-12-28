"use strict"

// Pretends to be a web browser: loads the URL and writes what it got to $OUT
const fs = require("node:fs")

const url = process.argv[2]
fetch(url).then(async response => {
    const body = Buffer.from(await response.arrayBuffer())
    fs.writeFileSync(process.env.OUT, JSON.stringify({
        url, status: response.status, type: response.headers.get("content-type"), body: body.toString("base64")
    }))
})
