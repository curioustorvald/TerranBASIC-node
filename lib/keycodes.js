"use strict"

// Keycodes used by the TSVM, see "Keycodes" in the manual. Keys are named after the 'keypress' event of node:readline.
const KEYCODES = {
    return: 66, enter: 66, backspace: 67, tab: 61, space: 62, escape: 131,
    up: 19, down: 20, left: 21, right: 22,
    insert: 133, delete: 112, pageup: 92, pagedown: 93, home: 3, end: 132,
    "`": 68, "'": 75, ";": 74, ",": 55, ".": 56, "/": 76, "[": 71, "]": 72, "-": 69, "=": 70, "+": 70, "\\": 73, "*": 17
}
for (let k = 0; k <= 9; k++) KEYCODES[k] = 7 + k
for (let k = 0; k < 26; k++) KEYCODES[String.fromCharCode(97 + k)] = 29 + k
for (let k = 1; k <= 12; k++) KEYCODES["f" + k] = 243 + k

const keycodeOf = (string, key = {}) => KEYCODES[key.name] ?? KEYCODES[string]

module.exports = { keycodeOf }
