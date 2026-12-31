// Small helpers shared by every tool.

// h('button', { class: 'x', onclick: fn }, 'text', childNode)
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key.startsWith('--')) el.style.setProperty(key, value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.filter((c) => c != null));
  return el;
}

const PATHS = {
  back: 'M19 12H5M11 6l-6 6 6 6',
  forward: 'M5 12h14M13 6l6 6-6 6',
  pattern: 'M4 4h16v16H4zM4 9.3h16M4 14.7h16M9.3 4v16M14.7 4v16',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  reset: 'M4 4v5h5M4.6 9A8 8 0 1 1 4 13',
  clock: 'M12 7v5l3.5 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  dice: 'M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01',
  close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

export const iconButton = (name, label, onclick) =>
  h('button', { class: 'icon-button', type: 'button', 'aria-label': label, onclick }, icon(name));

export const topBar = (left, title, ...right) =>
  h('header', { class: 'bar' }, left, h('h1', {}, title), ...right);

// Redraw whatever screen is showing, for changes made from a form or an Undo.
export const refresh = () => dispatchEvent(new Event('toolkit:refresh'));

export const newId = () => Date.now().toString(36);

// A pop-up form. onSubmit gets the form's FormData; onDelete adds a Delete button.
// second is another choice, as [label, action].
export function openForm({ title, submit, onSubmit, onDelete, second }, ...fields) {
  const dialog = h('dialog', { 'aria-labelledby': 'form-title', onclose: () => dialog.remove() },
    h('form', { method: 'dialog', onsubmit: (event) => onSubmit(new FormData(event.target)) },
      h('h2', { id: 'form-title' }, title),
      ...fields,
      h('div', { class: 'actions' },
        onDelete && h('button', { type: 'button', class: 'text danger', onclick: () => { dialog.close(); onDelete(); } }, 'Delete'),
        h('button', { type: 'button', class: 'text', onclick: () => dialog.close() }, 'Cancel'),
        second && h('button', { type: 'button', class: 'text', onclick: () => { dialog.close(); second[1](); } }, second[0]),
        h('button', { class: 'primary' }, submit))));
  document.body.append(dialog);
  dialog.showModal();
}

let toastTimer;
export function toast(message, onUndo) {
  const el = document.getElementById('toast');
  const hide = () => { clearTimeout(toastTimer); el.replaceChildren(); };
  hide();
  el.append(h('div', { class: 'toast' },
    h('span', {}, message),
    onUndo && h('button', { type: 'button', onclick: () => { hide(); onUndo(); } }, 'Undo')));
  toastTimer = setTimeout(hide, 7000);
}

// Storage is shared by every site on the same github.io address, so keys are prefixed.
//
// Everything is saved twice. localStorage is quick to read but phones write it to disk
// a few seconds late, so closing the app right after a change can lose it. The second
// copy, in IndexedDB, is written straight away. Each save has a rising number, and
// restoreSaved() uses whichever copy is newer when the app opens.
const PREFIX = 'toolkit:';
const REV = `${PREFIX}rev`;
const savedRev = () => Number(localStorage.getItem(REV)) || 0;

const database = new Promise((resolve, reject) => {
  const request = indexedDB.open('toolkit', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('saved');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
}).catch(() => null);

async function writeCopy(change) {
  const db = await database;
  if (!db) return;
  try {
    change(db.transaction('saved', 'readwrite', { durability: 'strict' }).objectStore('saved'));
  } catch (error) {
    console.error(error);
  }
}

function write(key, text) {
  const rev = Math.max(Date.now(), savedRev() + 1);
  if (text === null) localStorage.removeItem(PREFIX + key);
  else localStorage.setItem(PREFIX + key, text);
  localStorage.setItem(REV, rev);
  writeCopy((store) => {
    if (text === null) store.delete(PREFIX + key);
    else store.put(text, PREFIX + key);
    store.put(rev, REV);
  });
}

const savedKeys = () => Object.keys(localStorage).filter((key) => key.startsWith(PREFIX) && key !== REV);

// Run once, before anything is shown.
export async function restoreSaved() {
  const db = await database;
  if (!db) return;
  try {
    const copy = await new Promise((resolve, reject) => {
      const found = new Map();
      const request = db.transaction('saved').objectStore('saved').openCursor();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve(found);
        found.set(cursor.key, cursor.value);
        cursor.continue();
      };
    });
    if ((copy.get(REV) ?? 0) > savedRev()) {
      savedKeys().forEach((key) => { if (!copy.has(key)) localStorage.removeItem(key); });
      copy.forEach((value, key) => localStorage.setItem(key, value));
    } else if (savedKeys().length && copy.get(REV) !== savedRev()) {
      // The copy is missing or behind, such as the first time this version runs.
      const rev = savedRev() || Date.now();
      localStorage.setItem(REV, rev);
      const now = savedKeys().map((key) => [key, localStorage.getItem(key)]);
      writeCopy((store) => {
        store.clear();
        now.forEach(([key, value]) => store.put(value, key));
        store.put(rev, REV);
      });
    }
  } catch (error) {
    console.error(error);
  }
}

export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    write(key, JSON.stringify(value));
    return true;
  } catch {
    alert('Your phone would not save that change. Storage may be full or blocked.');
    return false;
  }
}
export const remove = (key) => write(key, null);

// Everything worth backing up. The GitHub key and the last screen stay on this phone.
const LOCAL_ONLY = ['github', 'lastTool'];
const backupKeys = () => savedKeys().map((key) => key.slice(PREFIX.length)).filter((key) => !LOCAL_ONLY.includes(key));
export const exportAll = () => Object.fromEntries(backupKeys().map((key) => [key, load(key)]));
export function importAll(data) {
  backupKeys().filter((key) => !(key in data)).forEach(remove);
  return Object.entries(data).filter(([key]) => !LOCAL_ONLY.includes(key)).every(([key, value]) => save(key, value));
}
