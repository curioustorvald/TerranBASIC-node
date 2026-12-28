"use strict"

/*
 * Layout of the Int32Array shared by the two threads.
 *
 * The interpreter is synchronous from top to bottom, so it runs on a worker thread where it can afford to block; the
 * main thread owns the terminal and always stays responsive. Whatever must get through to an interpreter busy with
 * a program (such as Ctrl-C) goes through here, everything else goes through a MessagePort.
 */
module.exports = {
    BREAK: 0,       // 1 if the user hit Ctrl-C
    REPLY: 1,       // 1 if the reply to the request made by the interpreter is on the port
    PENDING: 2,     // number of writes yet to be completed
    COLUMNS: 3,     // terminal size
    ROWS: 4,
    KEYS: 5,        // keycodes of the keys being held down...
    KEYS_LENGTH: 8, // ...of which there are eight
    LENGTH: 13,

    MAX_PENDING: 64
}
