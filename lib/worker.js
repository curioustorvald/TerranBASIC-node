"use strict"

const { workerData } = require("node:worker_threads")
const { createHost } = require("./host.js")
const basic = require("./basic.js")

const { port, shared, hostOptions, options } = workerData
port.postMessage({ type: "exit", code: basic(createHost(port, shared, hostOptions), options) })
