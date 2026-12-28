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
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  reset: 'M4 4v5h5M4.6 9A8 8 0 1 1 4 13',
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

let toastTimer;
export function toast(message, onUndo) {
  const el = document.getElementById('toast');
  const hide = () => { clearTimeout(toastTimer); el.replaceChildren(); };
  hide();
  el.append(h('div', { class: 'toast' },
    h('span', {}, message),
    h('button', { type: 'button', onclick: () => { hide(); onUndo(); } }, 'Undo')));
  toastTimer = setTimeout(hide, 7000);
}

// Storage is shared by every site on the same github.io address, so keys are prefixed.
const PREFIX = 'toolkit:';
export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    alert('Your phone would not save that change. Storage may be full or blocked.');
  }
}
