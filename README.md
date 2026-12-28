# Toolkit

A phone app for small everyday tools. It is a plain web app with no build step: it installs to the home screen and works offline.

## Tools

- **Counters**: as many as you like, each with its own name and color. Counts are whole numbers from 0 up. Tap a counter to open it full screen, where you can reset, edit or delete it.

Counts are saved on the phone only. Clearing the browser's site data erases them.

## Run it locally

    python3 -m http.server 8000

Then open http://localhost:8000.

## Add a tool

1. Create `tools/<name>.js` that exports `{ id, name, icon, summary, render }` (see `tools/counter.js`).
2. Add it to `TOOLS` in `app.js`.
3. Add the file to `FILES` in `sw.js` so it works offline.
