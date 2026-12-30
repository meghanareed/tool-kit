// Turns written crochet rows ("Row 9: Use color A, bs, 1dc, 2sc, …") into steps.

export const STITCHES = {
  ch: 'chain', sc: 'single crochet', dc: 'double crochet', bs: 'border stitch',
  hdc: 'half double crochet', tr: 'treble crochet', slst: 'slip stitch',
  inc: 'increase', dec: 'decrease', blo: 'back loop only', flo: 'front loop only',
};
// In mosaic crochet these reach down and cover the row below.
const TALL = new Set(['dc', 'tr']);

// "(2sc, 1dc) x 3" and "[2sc, 1dc] 3 times" become the stitches written out.
function expandRepeats(text) {
  const repeat = /[([]([^()[\]]*)[)\]]\s*(?:[x×*]\s*(\d+)|(?:repeat\s*)?(\d+)\s*(?:times|x))/i;
  for (let i = 0; i < 200 && repeat.test(text); i++) {
    text = text.replace(repeat, (_, inner, a, b) => Array(Math.min(Number(a ?? b), 500)).fill(inner).join(', '));
  }
  return text;
}

function parseStep(token) {
  const text = token.replace(/\.$/, '').trim();
  const match = text.replace(/sl\s*st/i, 'slst').match(/^(?:(\d+)\s*([a-z]+)|([a-z]+)\s*(\d+)?)$/i);
  const stitch = (match?.[2] ?? match?.[3])?.toLowerCase();
  if (Object.hasOwn(STITCHES, stitch ?? '')) return { count: Number(match[1] ?? match[4] ?? 1), stitch };
  return { note: text };
}

function parseBody(body, hint) {
  let color = hint ?? null;
  const text = body.replace(/\s+/g, ' ').replace(/^\s*(?:(?:use|with|in)\s+)?colou?r\s+(\w+)\s*[,.:;-]?\s*/i, (_, name) => {
    color = name.toUpperCase();
    return '';
  });
  const steps = expandRepeats(text).split(/[,;]/).map((t) => t.trim()).filter(Boolean).map(parseStep)
    // Very long leftovers are headings or charts that follow the last row.
    .filter((step) => !step.note || step.note.length <= 80);
  return { color, steps };
}

export function parsePattern(text) {
  const parts = text.split(/\bRows?\s+(\d+)(?:\s*(?:-|–|to)\s*(\d+))?\s*(?:\(([^)]*)\))?\s*:/i);
  const rows = [];
  for (let i = 1; i < parts.length; i += 4) {
    const [from, to, hint, body] = parts.slice(i, i + 4);
    const color = hint?.match(/^(?:colou?r\s+)?(\w)$/i)?.[1].toUpperCase();
    const row = parseBody(body, color);
    if (!row.steps.some((step) => step.stitch)) continue;
    const last = Math.min(Number(to ?? from), Number(from) + 999);
    for (let n = Number(from); n <= last; n++) rows.push({ n, ...row });
  }
  return rows;
}

export const stitchCount = (row) => row.steps.reduce((sum, step) => sum + (step.count ?? 0), 0);

// Things worth a second look before trusting the result.
export function describe(rows) {
  const totals = new Map();
  for (const row of rows) totals.set(stitchCount(row), (totals.get(stitchCount(row)) ?? 0) + 1);
  const [usual, matching] = [...totals].sort((a, b) => b[1] - a[1])[0];
  const mostlyEven = matching > rows.length / 2;
  const list = (found) => found.slice(0, 6).map((row) => row.n).join(', ') + (found.length > 6 ? '…' : '');
  const uneven = mostlyEven ? rows.filter((row) => stitchCount(row) !== usual) : [];
  const unread = rows.filter((row) => row.steps.some((step) => step.note && !/^(turn|fasten off)$/i.test(step.note)));
  const gaps = rows.filter((row, i) => i > 0 && row.n > rows[i - 1].n + 1);
  return {
    stitches: matching === rows.length ? usual : null,
    warnings: [
      uneven.length > 0 && `Most rows have ${usual} stitches, but these don't: ${list(uneven)}.`,
      unread.length > 0 && `Some wording wasn't recognized and will show as written, in rows: ${list(unread)}.`,
      gaps.length > 0 && `There are rows missing just before: ${list(gaps)}.`,
    ].filter(Boolean),
  };
}

// For drawing: one entry per stitch, true where the stitch covers the row below.
export function tallStitches(row) {
  return row.steps.flatMap((step) => Array(step.count ?? 0).fill(TALL.has(step.stitch)));
}
