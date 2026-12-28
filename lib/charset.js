"use strict"

// The TSVM uses a slightly modified CP437, see "Code Page" in the manual. Index: code point on the machine.
const CODEPAGE = Array.from(
    " ☺☻♥♦♣♠•█○◙♂♀♪♫☼►◄↕‼¶§▬↨↑↓→←∟↔▲▼" +
    Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "⌂" +
    "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥▯\uFFFD" +
    "áíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐" +
    "└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀" +
    "αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■█")

// Glyph for the code, control characters included (EMIT)
function glyph(code) {
    return CODEPAGE[code & 255]
}

// Character for the code: control characters keep their function, anything past the code page is Unicode (CHR)
function chr(code) {
    return (code >= 128 && code <= 255) ? CODEPAGE[code | 0] : String.fromCharCode(code)
}

// Program files are UTF-8; ones that aren't must have been written on the TSVM, one byte per character.
function decode(bytes) {
    try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
    }
    catch (_) {
        return Array.from(bytes, chr).join("")
    }
}

const ZERO_WIDTH = /^[\p{Mn}\p{Me}\p{Cf}]$/u
const WIDE = /^[\u1100-\u115F\u2E80-\u303E\u3041-\uA4CF\uA960-\uA97F\uAC00-\uD7A3\uF900-\uFAFF\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6\u{1F300}-\u{1F64F}\u{1F900}-\u{1F9FF}\u{20000}-\u{3FFFD}]$/u

// Number of terminal columns the character (one code point) takes up
function charWidth(char) {
    const code = char.codePointAt(0)
    if (code < 32 || (code >= 0x7F && code < 0xA0)) return 0
    if (code < 0x300) return 1
    return ZERO_WIDTH.test(char) ? 0 : WIDE.test(char) ? 2 : 1
}

module.exports = { glyph, chr, decode, charWidth }
