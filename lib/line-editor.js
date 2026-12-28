"use strict"

const { charWidth } = require("./charset.js")

/**
 * Editor for one line of input. It never touches anything but the text being typed, so that whatever the program has
 * put on the rest of the screen stays there.
 */
class LineEditor {
    /**
     * @param write function to print a string to the terminal
     * @param column column the cursor is on
     * @param getWidth function that returns the width of the terminal
     * @param history array of previous lines, if they should be available with the arrow keys
     */
    constructor({ write, column = 0, getWidth = () => 80, history = [] }) {
        this.write = write
        this.getWidth = getWidth
        this.startColumn = column % getWidth()
        this.lines = [...history, ""] // the last one is the line being typed
        this.lineIndex = history.length
        this.chars = []
        this.cursor = 0
    }

    // position of the character on the screen, counted from the beginning of the row the line starts on
    offsetOf(index) {
        const width = this.getWidth()
        let offset = this.startColumn
        for (let k = 0; k < index; k++) {
            const w = charWidth(this.chars[k])
            if (w === 2 && offset % width === width - 1) offset += 1 // wide character does not get cut in half
            offset += w
        }
        return offset
    }

    // Text from the character onwards. Where a wide character goes to the next row, there may be a leftover to cover.
    textFrom(index) {
        const width = this.getWidth()
        let offset = this.offsetOf(index)
        let text = ""
        for (const char of this.chars.slice(index)) {
            const w = charWidth(char)
            if (w === 2 && offset % width === width - 1) { text += " "; offset += 1 }
            text += char
            offset += w
        }
        return text
    }

    moveCursor(from, to) {
        const width = this.getWidth()
        const rows = Math.floor(to / width) - Math.floor(from / width)
        let sequence = ""
        if (rows < 0) sequence += `\x1b[${-rows}A`
        if (rows > 0) sequence += `\x1b[${rows}B`
        if (from !== to) {
            sequence += "\r"
            if (to % width > 0) sequence += `\x1b[${to % width}C`
        }
        return sequence
    }

    // replaces the characters between start and end, leaving the cursor after them
    splice(start, end, chars, newCursor = start + chars.length) {
        const oldEnd = this.offsetOf(this.chars.length)
        let output = this.moveCursor(this.offsetOf(this.cursor), this.offsetOf(start))

        this.chars.splice(start, end - start, ...chars)
        this.cursor = newCursor

        const newEnd = this.offsetOf(this.chars.length)
        const text = this.textFrom(start) + " ".repeat(Math.max(0, oldEnd - newEnd))
        const lastOffset = Math.max(oldEnd, newEnd)
        output += text
        // terminals hold the cursor on the last column until there's something to put on the next row
        if (text.length > 0 && lastOffset % this.getWidth() === 0) output += " \r"
        output += this.moveCursor(lastOffset, this.offsetOf(this.cursor))

        this.write(output)
    }

    goto(index) {
        index = Math.max(0, Math.min(this.chars.length, index))
        this.write(this.moveCursor(this.offsetOf(this.cursor), this.offsetOf(index)))
        this.cursor = index
    }

    recall(delta) {
        const index = this.lineIndex + delta
        if (index < 0 || index >= this.lines.length) return
        this.lines[this.lineIndex] = this.chars.join("")
        this.lineIndex = index
        this.splice(0, this.chars.length, Array.from(this.lines[index]))
    }

    startOfWord() {
        let k = this.cursor
        while (k > 0 && this.chars[k - 1] === " ") k--
        while (k > 0 && this.chars[k - 1] !== " ") k--
        return k
    }

    // Prints the line again, for when something else has been using the terminal
    redraw() {
        const cursor = this.cursor
        this.startColumn = 0
        this.cursor = 0
        this.splice(0, this.chars.length, [...this.chars], cursor)
    }

    finish(result) {
        this.goto(this.chars.length)
        this.write("\n")
        return result
    }

    /**
     * Takes a key as given by the 'keypress' event of node:readline.
     * @return {line} or {eof} if the user is done typing, undefined otherwise
     */
    keypress(string, key = {}) {
        const cursor = this.cursor
        const length = this.chars.length

        switch ((key.ctrl ? "ctrl-" : "") + key.name) {
            case "return": case "enter":
                return this.finish({ line: this.chars.join("") })
            case "ctrl-d":
                if (length === 0) return this.finish({ eof: true })
                // fall through
            case "delete":
                if (cursor < length) this.splice(cursor, cursor + 1, [])
                return
            case "backspace": case "ctrl-h":
                if (cursor > 0) this.splice(cursor - 1, cursor, [])
                return
            case "left": case "ctrl-b": return this.goto(cursor - 1)
            case "right": case "ctrl-f": return this.goto(cursor + 1)
            case "home": case "ctrl-a": return this.goto(0)
            case "end": case "ctrl-e": return this.goto(length)
            case "up": case "ctrl-p": return this.recall(-1)
            case "down": case "ctrl-n": return this.recall(1)
            case "ctrl-u": return this.splice(0, cursor, [])
            case "ctrl-k": return this.splice(cursor, length, [])
            case "ctrl-w": return this.splice(this.startOfWord(), cursor, [])
            case "tab": string = " "
        }

        if (string === undefined || key.ctrl || key.meta || /^\p{Cc}/u.test(string)) return
        this.splice(cursor, cursor, Array.from(string))
    }
}

module.exports = { LineEditor }
