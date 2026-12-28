# Terran BASIC for Node.js

[Terran BASIC](https://github.com/curioustorvald/TerranBASIC) is a dialect of BASIC which embraces the concept of functional programming. In other words: *BASIC and Haskell living together, mass hysteria!*

This is the reference interpreter, running on your terminal instead of the [TSVM](https://github.com/curioustorvald/tsvm).

```
npm install -g terranbasic
```

Node.js 22 or later is required.

## Usage

```
terranbasic                  start the editor
terranbasic program.bas      run the program and quit
terranbasic -i program.bas   run the program, then start the editor
```

On the editor, type in a program with line numbers and `RUN` it:

```
Ok
10 QSORT=[XS]~>IF LEN(XS)<1 THEN NIL ELSE QSORT(FILTER([X]~>X<HEAD XS,TAIL XS)) # HEAD(XS)!NIL # QSORT(FILTER([X]~>X>=HEAD XS,TAIL XS))
20 PRINT QSORT(7!9!4!5!2!3!1!8!6!NIL)
RUN
{1,2,3,4,5,6,7,8,9}
Ok
```

| Command | |
|---|---|
| `MANUAL` | opens the reference manual (`tbasman.pdf`) on your web browser |
| `RUN` | runs the program; Ctrl-C stops it |
| `LIST`, `LIST 10`, `LIST 10 50` | shows the program |
| `DELETE 10`, `DELETE 10 50` | deletes lines |
| `RENUM` | renumbers the lines by 10s |
| `NEW` | deletes the program |
| `LOAD name`, `SAVE name` | loads and saves the program; `SAVE` overwrites without asking |
| `CATALOG`, `CATALOG path` | lists the files |
| `SYSTEM` or Ctrl-D | quits |

`MANUAL` serves the bundled PDF from your own computer, so it works offline. Set `BROWSER` to choose the browser.

Scripts work too: start the file with `#!/usr/bin/env terranbasic`. Errors go to stderr, and the exit code is 0 on success, 1 on errors and 130 if stopped with Ctrl-C.

See [examples](examples) for programs to try.

## Differences from the TSVM

The language is the same; the machine it runs on is not.

- **Files** are relative to the current directory, and are in UTF-8. Files that aren't valid UTF-8 are taken as ones made on the TSVM.
- **A program with an error** given on the command line quits, instead of staying in the editor. Use `-i` for that.
- **`CHR` and `EMIT`** use the code page of the TSVM, converted to Unicode.
- **`TEXTFORE` and `TEXTBACK`** use the palette of the TSVM, or the closest colours your terminal can show.
- **`PLOT`** draws with braille characters, on 80 columns and 32 rows. The pixels share the screen with the text, so `CLS` clears them as well.
- **`GETKEYSDOWN`** is a guess, as terminals don't report the release of a key: a key counts as held down for 0.15 seconds after each press or repeat. Modifier keys are not available.
- **`PEEK` and `POKE`** have 8 MB of memory to play with. Negative addresses (hardware) read as zero and ignore writes, except that the keyboard and the memory size can be read.
- **`CPUT`, `CGET` and `CSTA`** raise an error, as there are no serial devices.
- **`TRON`** prints to stderr.

## Development

There are no dependencies and no build step: `npm start` runs the interpreter, `npm test` tests it.

`lib/basic.js` is `src/basic.js` of TerranBASIC with as few changes as possible, so that updates can be carried over with a diff. It runs on a worker thread and talks to the machine through `lib/host.js`; the main thread (`lib/cli.js`) owns the terminal. `test/expected` was made with the original interpreter.

### Releasing

```
npm version patch
git push --follow-tags
```

Pushing the tag makes GitHub Actions test and publish the package, using [trusted publishing](https://docs.npmjs.com/trusted-publishers).

npm can only trust a workflow for a package that already exists, so the very first version has to be published by hand. After pushing this repository to GitHub:

```
npm login
npm publish
npm trust github terranbasic --repo curioustorvald/TerranBASIC-node --file publish.yml --allow-publish
```

The trust expires unless something gets published through it within two days.

## Licence

MIT, see [COPYING](COPYING).
