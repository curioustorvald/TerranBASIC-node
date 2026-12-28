"use strict"

// Default palette of the TSVM, see "Colour Palette" in the manual: 6*8*5 levels of RGB, then 15 greys.
// 255 is transparent, for which undefined is returned.
const R = [0x00, 0x33, 0x66, 0x99, 0xCC, 0xFF]
const G = [0x00, 0x22, 0x44, 0x66, 0x99, 0xBB, 0xDD, 0xFF]
const B = [0x00, 0x44, 0x88, 0xBB, 0xFF]

function rgb(index) {
    index &= 255
    if (index === 255) return undefined
    if (index >= 240) return Array(3).fill((index - 240) * 0x11)
    return [R[(index / 40) | 0], G[((index / 5) | 0) % 8], B[index % 5]]
}

const CUBE = [0, 95, 135, 175, 215, 255] // levels of the xterm colour cube
const nearestLevel = (v) => CUBE.reduce((best, it, i) => (Math.abs(it - v) < Math.abs(CUBE[best] - v)) ? i : best, 0)

/**
 * @param index colour on the palette of the TSVM
 * @param isBackground self-explanatory
 * @param depth colour depth of the terminal in bits, as returned by tty.WriteStream.getColorDepth()
 * @return escape sequence that selects the closest colour the terminal can show
 */
function sgr(index, isBackground, depth) {
    if (depth < 4) return ""

    const base = isBackground ? 40 : 30
    const colour = rgb(index)
    if (colour === undefined) return `\x1b[${base + 9}m`

    const [r, g, b] = colour
    if (depth >= 24) return `\x1b[${base + 8};2;${r};${g};${b}m`
    if (depth >= 8) {
        const [cr, cg, cb] = colour.map(nearestLevel)
        return `\x1b[${base + 8};5;${16 + 36 * cr + 6 * cg + cb}m`
    }
    return `\x1b[${base + (r >> 7) + ((g >> 7) << 1) + ((b >> 7) << 2)}m`
}

module.exports = { rgb, sgr }
