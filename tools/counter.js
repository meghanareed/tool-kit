import { h, icon, iconButton, load, save, toast, topBar } from '../ui.js';

const COLORS = {
  Orchid: '#c77ddb',
  Teal: '#35a9b0',
  Marigold: '#eba937',
  Coral: '#f07f68',
  Moss: '#8fb04c',
  Sky: '#6da4ee',
  Rose: '#ee7fa6',
  Oat: '#cdbb9c',
};
const MAX = 999999;

const all = () => load('counters', []);
const find = (id) => all().find((c) => c.id === id);
const clamp = (n) => Math.min(MAX, Math.max(0, Math.trunc(Number(n)) || 0));

function patch(id, change) {
  save('counters', all().map((c) => (c.id === id ? { ...c, ...change(c) } : c)));
}

// One counter's number and its − / + buttons, used on both screens.
function controls(counter, afterChange) {
  const value = h('span', { class: 'value', '--digits': String(counter.count).length }, String(counter.count));
  const button = (name, label, step) => {
    const el = h('button', {
      type: 'button',
      'aria-label': `${label} ${counter.name}`,
      onclick: () => {
        patch(counter.id, (c) => ({ count: clamp(c.count + step) }));
        navigator.vibrate?.(12);
        const { count } = find(counter.id);
        value.textContent = count;
        value.style.setProperty('--digits', String(count).length);
        afterChange();
      },
    }, icon(name));
    return el;
  };
  return { value, pad: h('div', { class: 'pad' }, button('minus', 'Subtract one from', -1), button('plus', 'Add one to', 1)) };
}

function edit(counter, onSave, onDelete) {
  const names = Object.keys(COLORS);
  const used = all().map((c) => c.color);
  const picked = counter?.color ?? names.find((n) => !used.includes(n)) ?? names[used.length % names.length];

  const dialog = h('dialog', { 'aria-labelledby': 'edit-title', onclose: () => dialog.remove() },
    h('form', {
      method: 'dialog',
      onsubmit: (event) => {
        const data = new FormData(event.target);
        onSave({
          name: data.get('name').trim() || 'Counter',
          count: clamp(data.get('count')),
          color: data.get('color'),
        });
      },
    },
      h('h2', { id: 'edit-title' }, counter ? 'Edit counter' : 'New counter'),
      h('label', {}, 'Name',
        h('input', { name: 'name', maxlength: 40, autocomplete: 'off', placeholder: 'Blanket rows', value: counter?.name, autofocus: !counter })),
      h('label', {}, counter ? 'Count' : 'Start at',
        h('input', { name: 'count', type: 'number', inputmode: 'numeric', min: 0, max: MAX, step: 1, value: counter?.count ?? 0 })),
      h('fieldset', {},
        h('legend', {}, 'Color'),
        h('div', { class: 'swatches' }, ...names.map((name) =>
          h('input', { type: 'radio', name: 'color', value: name, 'aria-label': name, checked: name === picked, '--c': COLORS[name] })))),
      h('div', { class: 'actions' },
        onDelete && h('button', { type: 'button', class: 'text danger', onclick: () => { dialog.close(); onDelete(); } }, 'Delete'),
        h('button', { type: 'button', class: 'text', onclick: () => dialog.close() }, 'Cancel'),
        h('button', { class: 'primary' }, counter ? 'Save' : 'Add counter'))));
  document.body.append(dialog);
  dialog.showModal();
}

function renderList(root, goUp) {
  const redraw = () => renderList(root, goUp);
  const add = () => edit(null, (values) => {
    save('counters', [...all(), { id: Date.now().toString(36), ...values }]);
    redraw();
  });
  const counters = all();

  root.replaceChildren(
    topBar(iconButton('grid', 'All tools', () => goUp('#/')), 'Counters'),
    counters.length
      ? h('main', { class: 'counters' }, ...counters.map((c) => {
        const { value, pad } = controls(c, () => {});
        return h('section', { class: 'card', '--c': COLORS[c.color] },
          h('a', { href: `#/counter/${c.id}` }, h('span', { class: 'name' }, c.name), value),
          pad);
      }))
      : h('main', { class: 'empty' },
        h('p', {}, 'No counters yet. Add one for each thing you want to keep count of.')),
    h('button', { class: 'primary add', type: 'button', onclick: add }, icon('plus'), 'New counter'));
}

function renderOne(root, id, goUp) {
  const counter = find(id);
  if (!counter) return goUp('#/counter');
  // Undo can be tapped after leaving this screen, so redraw whatever is showing.
  const refresh = () => dispatchEvent(new Event('toolkit:refresh'));
  const syncReset = () => { reset.disabled = find(id).count === 0; };

  const reset = iconButton('reset', 'Reset to 0', () => {
    const before = find(id).count;
    patch(id, () => ({ count: 0 }));
    refresh();
    toast(`${counter.name} reset to 0`, () => {
      // Keep anything counted since the reset.
      patch(id, (c) => ({ count: clamp(before + c.count) }));
      refresh();
    });
  });
  const change = iconButton('edit', 'Edit counter', () => edit(find(id),
    (values) => { patch(id, () => values); refresh(); },
    () => {
      const list = all();
      const index = list.findIndex((c) => c.id === id);
      const [removed] = list.splice(index, 1);
      save('counters', list);
      goUp('#/counter');
      toast(`${removed.name} deleted`, () => {
        const now = all();
        now.splice(index, 0, removed);
        save('counters', now);
        refresh();
      });
    }));

  const { value, pad } = controls(counter, syncReset);
  value.setAttribute('aria-live', 'polite');
  syncReset();
  root.replaceChildren(
    h('div', { class: 'single', '--c': COLORS[counter.color] },
      topBar(iconButton('back', 'Back to counters', () => goUp('#/counter')), counter.name, reset, change),
      h('main', {}, value, pad)));
}

export default {
  id: 'counter',
  name: 'Counters',
  icon: 'plus',
  summary: () => {
    const n = all().length;
    return n === 0 ? 'Count anything' : n === 1 ? '1 counter' : `${n} counters`;
  },
  render: (root, [id], goUp) => (id ? renderOne(root, id, goUp) : renderList(root, goUp)),
};
