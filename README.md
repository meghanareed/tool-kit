# Toolkit

A phone app for small everyday tools. It is a plain web app with no build step: it installs to the home screen and works offline.

## Tools

- **Counters**: as many as you like, each with its own name and color. Counts are whole numbers from 0 up. Tap a counter to open it full screen, where you can reset, edit or delete it.
- **Patterns**: open a crochet pattern PDF (or paste its text) and follow the written rows step by step, with a picture of the row in your yarn colors. It reads rows like `Row 9: Use color A, bs, 1dc, 2sc`.
- **Last time I…**: log when you did something and see how many days it has been, longest ago first. Tap an item for its history.
- **Random picker**: flip a coin, roll dice, or pick from your own lists.

Everything is saved on the phone only. Clearing the browser's site data erases it, so the tool list has buttons to save and restore a backup file.

## Run it locally

    python3 -m http.server 8000

Then open http://localhost:8000.

## Add a tool

1. Create `tools/<name>.js` that exports `{ id, name, icon, color, summary, render }` (see `tools/counter.js`).
2. Add it to `TOOLS` in `app.js`.
3. Add the file to `FILES` in `sw.js` so it works offline.

## Patterns and copyright

Patterns are opened and saved only on the phone. Don't commit pattern files to this repository: it is public.

## Third-party code

`vendor/pdfjs` is [PDF.js](https://mozilla.github.io/pdf.js/) 6.5.438 by Mozilla (Apache 2.0, see its `LICENSE`), copied unchanged from the `pdfjs-dist` package's `legacy/build` folder.
