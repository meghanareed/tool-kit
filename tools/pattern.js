import { h, icon, iconButton, load, newId, openForm, refresh, remove, save, toast, topBar } from '../ui.js';
import { STITCHES, describe, parsePattern, tallStitches } from './pattern-parse.js';

// 'patterns' holds a small entry per pattern: { id, name, colors, side, awake, row, step, rowCount, lastRow }.
// The rows themselves never change, so they are stored apart as 'pattern:<id>'.
// row is a position in the rows list; step counts the finished steps in that row.
const all = () => load('patterns', []);
const find = (id) => all().find((p) => p.id === id);
const patch = (id, change) => save('patterns', all().map((p) => (p.id === id ? { ...p, ...change } : p)));

const DEFAULT_COLORS = ['#1d1d20', '#f59b0b', '#35a9b0', '#c77ddb', '#8fb04c', '#ee7fa6'];
const NO_COLOR = '-';
const colorKey = (row) => row.color ?? NO_COLOR;
const colorName = (key) => (key === NO_COLOR ? 'Yarn color' : `Color ${key}`);

// Dark or light text, whichever reads better on a yarn color.
function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#17191f' : '#f1f0ec';
}

const stepText = (step) => step.note ?? `${step.count} ${step.stitch === 'slst' ? 'sl st' : step.stitch}`;

/* Reading a pattern */

async function readPdf(file, onProgress) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), verbosity: 0 });
  try {
    const pdf = await task.promise;
    let text = '';
    for (let n = 1; n <= pdf.numPages; n++) {
      onProgress(`Reading page ${n} of ${pdf.numPages}…`);
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      text += `${items.map((item) => (item.str ?? '') + (item.hasEOL ? '\n' : '')).join('')}\n`;
      page.cleanup();
    }
    return text;
  } finally {
    task.destroy();
  }
}

const nameFromFile = (name) =>
  name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

const colorFields = (colors) => h('fieldset', {},
  h('legend', {}, 'Match these to your yarn'),
  h('div', { class: 'yarns' }, ...Object.entries(colors).map(([key, value]) =>
    h('label', { class: 'yarn' }, h('input', { type: 'color', name: `color-${key}`, value }), colorName(key)))));
const readColors = (data, colors) =>
  Object.fromEntries(Object.keys(colors).map((key) => [key, data.get(`color-${key}`)]));
const nameField = (value) => h('label', {}, 'Name',
  h('input', { name: 'name', maxlength: 60, autocomplete: 'off', value, placeholder: 'My blanket' }));

function confirmPattern(rows, name) {
  const { stitches, warnings } = describe(rows);
  const keys = [...new Set(rows.map(colorKey))];
  const colors = Object.fromEntries(keys.map((key, i) => [key, DEFAULT_COLORS[i % DEFAULT_COLORS.length]]));
  openForm({
    title: `Found ${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`,
    submit: 'Add pattern',
    onSubmit: (data) => {
      const id = newId();
      if (!save(`pattern:${id}`, rows)) return;
      save('patterns', [...all(), {
        id, name: data.get('name').trim() || 'Pattern', colors: readColors(data, colors),
        side: 'right', awake: true, row: 0, step: 0, rowCount: rows.length, lastRow: rows.at(-1).n,
      }]);
      location.replace(`#/pattern/${id}`);
    },
  },
    h('p', { class: 'note' }, `Row ${rows[0].n} to row ${rows.at(-1).n}. ${stitches ? `Every row has ${stitches} stitches.` : ''}`),
    ...warnings.map((text) => h('p', { class: 'note' }, text)),
    nameField(name),
    colorFields(colors));
}

function renderNew(root, goUp) {
  const status = h('p', { class: 'note', role: 'status' });
  const use = (text, name) => {
    const rows = parsePattern(text);
    if (rows.length) {
      status.textContent = '';
      confirmPattern(rows, name);
    } else {
      status.textContent = text.trim().length < 50
        ? "There's no readable text in this file. It may be a scan or pictures only. If the pattern has written rows somewhere, paste them below."
        : 'No written rows found. This reads rows that look like “Row 9: 1dc, 2sc, 1dc”. Charts on their own can’t be read.';
    }
  };
  const input = h('input', {
    type: 'file', accept: 'application/pdf,.pdf,text/plain,.txt', class: 'file',
    onchange: async () => {
      const [file] = input.files;
      if (!file) return;
      input.disabled = true;
      status.textContent = 'Opening the file…';
      try {
        const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
        const text = isPdf ? await readPdf(file, (message) => { status.textContent = message; }) : await file.text();
        // The person may have left this screen while it was reading.
        if (input.isConnected) use(text, nameFromFile(file.name));
      } catch (error) {
        console.error(error);
        status.textContent = error?.name === 'PasswordException'
          ? 'This PDF has a password, so it can’t be opened here. You can paste the written rows below.'
          : 'That file couldn’t be opened. The first PDF needs an internet connection. You can also paste the written rows below.';
      }
      input.disabled = false;
      input.value = '';
    },
  });
  const box = h('textarea', { placeholder: 'Row 1: Use color A, 20sc\nRow 2: Use color B, 2sc, 16dc, 2sc' });
  root.replaceChildren(
    topBar(iconButton('back', 'Back to patterns', () => goUp('#/pattern')), 'Add a pattern'),
    h('main', { class: 'new-pattern' },
      h('p', {}, 'Choose a pattern that has written rows. It stays on this phone and isn’t uploaded anywhere.'),
      h('label', { class: 'primary choose' }, 'Choose a PDF', input),
      status,
      h('label', {}, 'Or paste the written rows', box),
      h('button', { class: 'text', type: 'button', onclick: () => use(box.value, '') }, 'Use pasted rows')));
}

/* The list of patterns */

function renderList(root, goUp) {
  const patterns = all();
  root.replaceChildren(
    topBar(iconButton('grid', 'All tools', () => goUp('#/')), 'Patterns'),
    patterns.length
      ? h('main', { class: 'log' }, ...patterns.map((p) => {
        const row = load(`pattern:${p.id}`, [])[p.row];
        return h('a', { class: 'pattern-link', href: `#/pattern/${p.id}` },
          h('strong', {}, p.name),
          h('small', {}, `Row ${row?.n ?? '?'} of ${p.lastRow}`),
          h('span', { class: 'progress', '--done': p.row / Math.max(1, p.rowCount) }));
      }))
      : h('main', { class: 'empty' },
        h('p', {}, 'No patterns yet. Add a crochet pattern with written rows and follow it stitch by stitch.')),
    h('a', { class: 'primary add', href: '#/pattern/new' }, icon('plus'), 'Add pattern'));
}

/* Drawing */

// What shows at one stitch once every row up to (now, doneStitches) is worked.
function shownColor(ctx, r, s) {
  const { rows, tall, now, done, colors } = ctx;
  const above = r + 1;
  const covered = above <= now && tall(above)[s] && (above < now || s < done);
  return colors[colorKey(rows[covered ? above : r])];
}

function sizeCanvas(canvas) {
  const { width, height } = canvas.getBoundingClientRect();
  const scale = devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const g = canvas.getContext('2d');
  g.scale(scale, scale);
  return { g, width, height };
}

// The whole row across the screen, on top of the rows already worked.
function drawMap(canvas, ctx) {
  const { g, width, height } = sizeCanvas(canvas);
  const { now, done, total, side, tall } = ctx;
  if (!total) return;
  const cell = Math.min(width / total, 12);
  const size = cell * total;
  const x = (s) => (width - size) / 2 + (side === 'right' ? total - 1 - s : s) * cell;
  const rowHeight = Math.max(cell, 1.5);
  const top = 12;
  for (let r = now, y = top; r >= 0 && y < height; r--) {
    const tallRow = r === now ? rowHeight * 3 : rowHeight;
    const width_ = tall(r).length;
    for (let s = 0; s < width_; s++) {
      g.globalAlpha = r === now && s >= done ? 0.3 : 1;
      g.fillStyle = shownColor(ctx, r, s);
      g.fillRect(x(s), y, cell + 0.4, tallRow + 0.4);
    }
    y += tallRow;
  }
  g.globalAlpha = 1;
  const at = Math.min(width - 6, Math.max(6, x(Math.min(done, total - 1)) + cell / 2));
  g.fillStyle = '#f1f0ec';
  g.beginPath();
  g.moveTo(at - 6, 0); g.lineTo(at + 6, 0); g.lineTo(at, 10);
  g.fill();
}

// The stitches around your place, big enough to compare with the blanket.
function drawZoom(canvas, ctx) {
  const { g, width, height } = sizeCanvas(canvas);
  const { now, done, next, side, tall } = ctx;
  const cell = 20;
  const lead = Math.round(width / cell / 3) * cell;
  const x = (s) => (side === 'right' ? width - lead - (s - done + 1) * cell : lead + (s - done) * cell);
  const span = Math.ceil(width / cell);
  for (let r = now, y = 3; r >= 0 && y < height; r--, y += cell) {
    const { length } = tall(r);
    for (let s = Math.max(0, done - span); s < Math.min(length, done + span); s++) {
      const todo = r === now && s >= done;
      const color = shownColor(ctx, r, s);
      g.globalAlpha = 1;
      g.fillStyle = '#4a4f5d';
      g.fillRect(x(s), y, cell, cell);
      g.fillStyle = '#17191f';
      g.fillRect(x(s) + 0.5, y + 0.5, cell - 1, cell - 1);
      g.globalAlpha = todo && s >= next ? 0.4 : 1;
      g.fillStyle = color;
      g.fillRect(x(s) + 0.5, y + 0.5, cell - 1, cell - 1);
      if (r === now && tall(r)[s]) {
        g.strokeStyle = inkOn(color);
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x(s) + 5, y + 5); g.lineTo(x(s) + cell - 5, y + cell - 5);
        g.moveTo(x(s) + cell - 5, y + 5); g.lineTo(x(s) + 5, y + cell - 5);
        g.stroke();
      }
    }
  }
  g.globalAlpha = 1;
  if (next > done) {
    g.strokeStyle = '#f1f0ec';
    g.lineWidth = 3;
    g.strokeRect(Math.min(x(done), x(next - 1)), 3, (next - done) * cell, cell);
  }
}

/* Keeping the screen on while following a pattern */

let wakeLock = null;
let wantAwake = false;
async function keepAwake(on) {
  wantAwake = on;
  if (!on) {
    wakeLock?.release().catch(() => {});
    wakeLock = null;
  } else if (!wakeLock || wakeLock.released) {
    try {
      const lock = await navigator.wakeLock?.request('screen');
      if (wantAwake) wakeLock = lock;
      else lock?.release();
    } catch { /* Not allowed right now, such as in battery saver. */ }
  }
}
addEventListener('hashchange', () => {
  if (!/^#\/pattern\/(?!new)./.test(location.hash)) keepAwake(false);
});

/* Following a pattern */

function renderOne(root, id, goUp) {
  const pattern = find(id);
  const rows = load(`pattern:${id}`, null);
  if (!pattern || !rows) return goUp('#/pattern');
  keepAwake(pattern.awake);

  const tallCache = new Map();
  const tall = (r) => {
    if (!tallCache.has(r)) tallCache.set(r, tallStitches(rows[r]));
    return tallCache.get(r);
  };
  let { row, step } = pattern;

  const go = (newRow, newStep) => {
    row = newRow;
    step = newStep;
    patch(id, { row, step });
    update();
  };
  // Jumps can be undone, because losing your place is the worst thing this could do.
  const jump = (newRow, newStep) => {
    const before = [row, step];
    if (newRow === row && newStep === step) return;
    go(newRow, newStep);
    toast(newRow === before[0] ? 'Moved in this row' : `Moved to row ${rows[newRow].n}`, () => {
      patch(id, { row: before[0], step: before[1] });
      refresh();
    });
  };
  const forward = () => {
    navigator.vibrate?.(12);
    if (step < rows[row].steps.length) go(row, step + 1);
    else if (row < rows.length - 1) go(row + 1, 0);
  };
  const back = () => {
    if (step > 0) go(row, step - 1);
    else if (row > 0) go(row - 1, rows[row - 1].steps.length);
  };

  const pickRow = () => openForm({
    title: 'Go to row',
    submit: 'Go',
    onSubmit: (data) => {
      const target = rows.findIndex((r) => r.n === Number(data.get('row')));
      if (target >= 0) jump(target, 0);
      else toast(`There is no row ${data.get('row')} in this pattern`);
    },
  }, h('label', {}, `Row number, ${rows[0].n} to ${pattern.lastRow}`,
    h('input', { name: 'row', type: 'number', inputmode: 'numeric', required: true, autofocus: true, value: rows[row].n, onfocus: (event) => event.target.select() })));

  const settings = () => openForm({
    title: 'Pattern settings',
    submit: 'Save',
    onSubmit: (data) => {
      patch(id, {
        name: data.get('name').trim() || 'Pattern',
        colors: readColors(data, pattern.colors),
        side: data.get('side'),
        awake: data.has('awake'),
      });
      refresh();
    },
    onDelete: () => {
      const list = all();
      const index = list.findIndex((p) => p.id === id);
      const [removed] = list.splice(index, 1);
      save('patterns', list);
      remove(`pattern:${id}`);
      goUp('#/pattern');
      toast(`${removed.name} deleted`, () => {
        if (!save(`pattern:${id}`, rows)) return;
        const now = all();
        now.splice(index, 0, removed);
        save('patterns', now);
        refresh();
      });
    },
  },
    nameField(pattern.name),
    colorFields(pattern.colors),
    h('fieldset', { class: 'chips' },
      h('legend', {}, 'Rows in the picture start on the'),
      ...['right', 'left'].map((side) => h('label', { class: 'chip' }, side === 'right' ? 'Right' : 'Left',
        h('input', { type: 'radio', name: 'side', value: side, checked: side === pattern.side })))),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', name: 'awake', checked: pattern.awake }), 'Keep the screen on'));

  const map = h('canvas', { class: 'map', 'aria-hidden': 'true' });
  const zoom = h('canvas', { class: 'zoom', 'aria-hidden': 'true' });
  const rowLabel = h('strong');
  const colorLabel = h('span');
  const previousRow = iconButton('back', 'Previous row', () => jump(row - 1, 0));
  const nextRow = iconButton('forward', 'Next row', () => jump(row + 1, 0));
  const current = h('strong');
  const meaning = h('span', { class: 'meaning' });
  const count = h('span', { class: 'count' });
  const steps = h('div', { class: 'steps', role: 'group', 'aria-label': 'All steps in this row' });
  const backButton = h('button', { class: 'step-back', type: 'button', onclick: back }, 'Back');
  const nextButton = h('button', { class: 'step-next', type: 'button', onclick: forward });
  const follow = h('div', { class: 'follow' },
    topBar(iconButton('back', 'Back to patterns', () => goUp('#/pattern')), pattern.name,
      iconButton('edit', 'Pattern settings', settings)),
    h('div', { class: 'row-banner' }, previousRow,
      h('button', { type: 'button', class: 'row-name', onclick: pickRow }, rowLabel, colorLabel), nextRow),
    map, zoom,
    h('div', { class: 'current', 'aria-live': 'polite' }, current, meaning, count),
    steps,
    h('div', { class: 'step-buttons' }, backButton, nextButton));
  let drawnRow = null;

  function update() {
    const now = rows[row];
    const total = tall(row).length;
    const size = (list) => list.reduce((sum, s) => sum + (s.count ?? 0), 0);
    const done = size(now.steps.slice(0, step));
    const active = now.steps[step];
    const next = done + (active?.count ?? 0);
    const key = colorKey(now);
    const yarn = pattern.colors[key];
    const last = row === rows.length - 1;

    follow.style.setProperty('--yarn', yarn);
    follow.style.setProperty('--yarn-ink', inkOn(yarn));
    rowLabel.textContent = `Row ${now.n} of ${pattern.lastRow}`;
    colorLabel.textContent = key === NO_COLOR ? '' : colorName(key);
    previousRow.disabled = row === 0;
    nextRow.disabled = last;

    if (active) {
      current.textContent = stepText(active);
      meaning.textContent = STITCHES[active.stitch] ?? '';
      count.textContent = !active.count ? `After stitch ${done} of ${total}`
        : active.count === 1 ? `Stitch ${next} of ${total}` : `Stitches ${done + 1} to ${next} of ${total}`;
      nextButton.textContent = step === now.steps.length - 1 ? 'Finish row' : `Next: ${stepText(now.steps[step + 1])}`;
    } else {
      current.textContent = last ? 'All done!' : 'Row done';
      meaning.textContent = last ? 'That was the last row.' : `Row ${rows[row + 1].n} is next${rows[row + 1].color ? `, in color ${rows[row + 1].color}` : ''}`;
      count.textContent = `${total} stitches worked`;
      nextButton.textContent = last ? 'Finished' : `Start row ${rows[row + 1].n}`;
    }
    current.classList.toggle('wordy', current.textContent.length > 9);
    nextButton.disabled = last && !active;
    backButton.disabled = row === 0 && step === 0;

    if (drawnRow !== row) {
      steps.replaceChildren(...now.steps.map((s, i) =>
        h('button', { type: 'button', class: tallStitches({ steps: [s] }).some(Boolean) ? 'tall' : '', onclick: () => jump(row, i) }, stepText(s))));
      drawnRow = row;
    }
    [...steps.children].forEach((el, i) => {
      el.classList.toggle('done', i < step);
      if (i === step) el.setAttribute('aria-current', 'step');
      else el.removeAttribute('aria-current');
    });
    const target = steps.children[Math.min(step, now.steps.length - 1)];
    if (target) steps.scrollTop = target.offsetTop - steps.clientHeight / 2 + target.offsetHeight / 2;

    const ctx = { rows, tall, now: row, done, next, total, side: pattern.side, colors: pattern.colors };
    drawMap(map, ctx);
    drawZoom(zoom, ctx);
  }

  root.replaceChildren(follow);
  update();
  // Redraw the pictures when the phone is turned.
  let first = true;
  const observer = new ResizeObserver(() => {
    if (!follow.isConnected) return observer.disconnect();
    if (!first) update();
    first = false;
  });
  observer.observe(follow);
}

export default {
  id: 'pattern',
  name: 'Patterns',
  icon: 'pattern',
  color: '#c77ddb',
  summary: () => {
    const n = all().length;
    return n === 0 ? 'Follow crochet rows stitch by stitch' : n === 1 ? '1 pattern' : `${n} patterns`;
  },
  render: (root, [id], goUp) =>
    (id === 'new' ? renderNew(root, goUp) : id ? renderOne(root, id, goUp) : renderList(root, goUp)),
};
