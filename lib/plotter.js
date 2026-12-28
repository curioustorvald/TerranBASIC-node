"use strict"

// The TSVM has 560x448 pixels over 80x32 characters. A braille character has 2x4 dots, which makes a dot exactly
// 3.5x3.5 pixels wide.
const WIDTH = 560, HEIGHT = 448, COLS = 80, ROWS = 32
const DOT = WIDTH / (COLS * 2)
const DOT_BITS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]]
const TRANSPARENT = 255

// Draws pixels on the terminal using braille characters
class Plotter {
    // @param drawCell function(row, col, char, colour) to put a character on the screen
    constructor(drawCell) {
        this.drawCell = drawCell
        this.reset()
    }

    // forgets everything drawn
    reset() {
        this.dots = new Uint8Array(COLS * ROWS)
        this.colours = new Uint8Array(COLS * ROWS)
    }

    plot(x, y, colour) {
        x = Math.floor(x); y = Math.floor(y); colour &= 255
        if (!(x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT)) return

        const dx = (x / DOT) | 0, dy = (y / DOT) | 0
        const cell = (dy >> 2) * COLS + (dx >> 1)
        const bit = DOT_BITS[dy & 3][dx & 1]
        const dots = (colour === TRANSPARENT) ? this.dots[cell] & ~bit : this.dots[cell] | bit
        if (colour === TRANSPARENT) colour = this.colours[cell]

        if (dots === this.dots[cell] && colour === this.colours[cell]) return
        this.dots[cell] = dots
        this.colours[cell] = colour
        this.redraw(cell)
    }

    clear() {
        this.dots.forEach((dots, cell) => {
            this.dots[cell] = 0
            if (dots !== 0) this.redraw(cell)
        })
    }

    redraw(cell) {
        const dots = this.dots[cell]
        this.drawCell((cell / COLS) | 0, cell % COLS, dots ? String.fromCharCode(0x2800 + dots) : " ", this.colours[cell])
    }
}

module.exports = { Plotter }
