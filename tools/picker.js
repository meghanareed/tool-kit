import { h, iconButton, load, newId, openForm, refresh, save, toast, topBar } from '../ui.js';

const MODES = { coin: 'Coin', dice: 'Dice', list: 'Lists' };
const SIDES = [4, 6, 8, 10, 12, 20, 100];

const settings = () => ({ mode: 'coin', count: 1, sides: 6, listId: null, ...load('picker', {}) });
const lists = () => load('lists', []);

// Results for the current choice, newest first. Not saved.
let results = [];
function set(change) {
  save('picker', { ...settings(), ...change });
  results = [];
  refresh();
}

// A fair whole number from 0 to n - 1.
function random(n) {
  const limit = 2 ** 32 - (2 ** 32 % n);
  const box = new Uint32Array(1);
  do crypto.getRandomValues(box); while (box[0] >= limit);
  return box[0] % n;
}

function pick({ mode, count, sides }, list) {
  if (mode === 'coin') return { text: random(2) ? 'Heads' : 'Tails' };
  if (mode === 'list') return { text: list.options[random(list.options.length)] };
  const rolls = Array.from({ length: count }, () => random(sides) + 1);
  return {
    text: String(rolls.reduce((sum, n) => sum + n, 0)),
    detail: count > 1 ? rolls.join(' + ') : null,
  };
}

const chips = (name, label, options, current, onpick, className = '') =>
  h('fieldset', { class: `chips ${className}` },
    h('legend', {}, label),
    ...options.map(([value, text]) => h('label', { class: 'chip' }, text,
      h('input', { type: 'radio', name, value, checked: value === current, onchange: () => onpick(value) }))));

const parseOptions = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);

function editList(list) {
  const check = () => box.setCustomValidity(parseOptions(box.value).length < 2 ? 'Add at least two options, one on each line.' : '');
  const box = h('textarea', { name: 'options', placeholder: 'Pizza\nTacos\nSoup', oninput: check }, list?.options.join('\n') ?? '');
  check();
  openForm({
    title: list ? 'Edit list' : 'New list',
    submit: list ? 'Save' : 'Add list',
    onSubmit: (data) => {
      const values = { name: data.get('name').trim() || 'List', options: parseOptions(data.get('options')) };
      const id = list?.id ?? newId();
      save('lists', list
        ? lists().map((other) => (other.id === id ? { id, ...values } : other))
        : [...lists(), { id, ...values }]);
      set({ listId: id });
    },
    onDelete: list && (() => {
      const now = lists();
      const index = now.findIndex((other) => other.id === list.id);
      now.splice(index, 1);
      save('lists', now);
      set({ listId: null });
      toast(`${list.name} deleted`, () => {
        const later = lists();
        later.splice(index, 0, list);
        save('lists', later);
        set({ listId: list.id });
      });
    }),
  },
    h('label', {}, 'Name',
      h('input', { name: 'name', maxlength: 40, autocomplete: 'off', placeholder: 'Dinner', value: list?.name, autofocus: !list })),
    h('label', {}, 'Options, one on each line', box));
}

function showResult(el, prompt) {
  const [latest, ...older] = results;
  if (!latest) return el.replaceChildren(h('p', {}, prompt));
  const { length } = latest.text;
  el.replaceChildren(...[
    h('div', { class: `big ${length <= 3 ? 'short' : length > 24 ? 'long' : ''}` }, latest.text),
    latest.detail && h('p', {}, latest.detail),
    older.length > 0 && h('p', {}, `Before that: ${older.map((r) => r.text).join(', ')}`),
  ].filter(Boolean));
}

function render(root, path, goUp) {
  const now = settings();
  const saved = lists();
  const list = saved.find((l) => l.id === now.listId) ?? saved[0];
  const needsList = now.mode === 'list' && !list;
  const [label, prompt] = {
    coin: ['Flip', 'Heads or tails?'],
    dice: ['Roll', `${now.count === 1 ? 'One die' : `${now.count} dice`}, ${now.sides} sides`],
    list: needsList
      ? ['New list', 'Make a list, like dinner ideas or whose turn it is, and let this choose.']
      : ['Pick one', `${list?.options.length} options in ${list?.name}`],
  }[now.mode];

  const result = h('div', { class: 'result', 'aria-live': 'polite' });
  showResult(result, prompt);

  const go = () => {
    if (needsList) return editList();
    results = [pick(now, list), ...results].slice(0, 5);
    navigator.vibrate?.(12);
    showResult(result, prompt);
    // Restart the landing animation, so a repeated result still looks new.
    result.classList.remove('fresh');
    void result.offsetWidth;
    result.classList.add('fresh');
  };

  const options = {
    coin: () => [],
    dice: () => [
      chips('count', 'How many', [1, 2, 3, 4, 5, 6].map((n) => [n, n]), now.count, (count) => set({ count })),
      chips('sides', 'Sides', SIDES.map((n) => [n, n]), now.sides, (sides) => set({ sides })),
    ],
    list: () => (needsList ? [] : [
      chips('list', 'List', saved.map((l) => [l.id, l.name]), list.id, (listId) => set({ listId })),
      h('div', { class: 'actions' },
        h('button', { class: 'text', type: 'button', onclick: () => editList(list) }, 'Edit list'),
        h('button', { class: 'text', type: 'button', onclick: () => editList() }, 'New list')),
    ]),
  }[now.mode]();

  root.replaceChildren(h('div', { class: 'picker' },
    topBar(iconButton('grid', 'All tools', () => goUp('#/')), 'Random picker'),
    chips('mode', '', Object.entries(MODES), now.mode, (mode) => set({ mode }), 'modes'),
    result,
    ...options,
    h('button', { class: 'go', type: 'button', onclick: go }, label)));
}

export default {
  id: 'picker',
  name: 'Random picker',
  icon: 'dice',
  color: '#f07f68',
  summary: () => 'Coin, dice or your own lists',
  render,
};
