import { h, icon, iconButton, load, newId, openForm, refresh, save, toast, topBar } from '../ui.js';

// Each item is { id, name, dates }, with dates as 'YYYY-MM-DD', newest first.
const all = () => load('last', []);
const find = (id) => all().find((item) => item.id === id);
const patch = (id, change) =>
  save('last', all().map((item) => (item.id === id ? { ...item, ...change(item) } : item)));

function today() {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}
// Whole calendar days, unaffected by clock changes.
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
const showDate = (date) => new Date(date).toLocaleDateString(undefined,
  { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
const plural = (n) => (n === 1 ? '1 day' : `${n} days`);

function ago(date) {
  if (!date) return 'Not logged yet';
  const days = daysBetween(date, today());
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days} days ago`;
}

const withDate = (dates, date) => [...new Set([...dates, date])].sort().reverse();

function logDate(id, date) {
  const item = find(id);
  if (item.dates.includes(date)) return;
  patch(id, ({ dates }) => ({ dates: withDate(dates, date) }));
  navigator.vibrate?.(12);
  refresh();
  toast(`${item.name} logged`, () => {
    patch(id, ({ dates }) => ({ dates: dates.filter((d) => d !== date) }));
    refresh();
  });
}

const nameField = (value) => h('label', {}, 'Name',
  h('input', { name: 'name', maxlength: 60, autocomplete: 'off', placeholder: 'Changed the air filter', value, autofocus: !value }));
const dateField = (label) => h('label', {}, label,
  h('input', { name: 'date', type: 'date', max: today(), value: today(), required: true }));
const readName = (data) => data.get('name').trim() || 'Untitled';

function didButton(item, label) {
  const done = item.dates[0] === today();
  return h('button', { class: 'did', type: 'button', disabled: done, 'aria-label': `${item.name}: ${done ? 'done today' : label}`, onclick: () => logDate(item.id, today()) },
    done ? 'Done' : label);
}

function renderList(root, goUp) {
  const add = () => openForm({
    title: 'New item',
    submit: 'Add item',
    onSubmit: (data) => {
      save('last', [...all(), { id: newId(), name: readName(data), dates: [data.get('date')] }]);
      refresh();
    },
  }, nameField(), dateField('Last done'));

  // Longest ago first; items with nothing logged go to the top.
  const items = all().sort((a, b) => (a.dates[0] ?? '').localeCompare(b.dates[0] ?? ''));

  root.replaceChildren(
    topBar(iconButton('grid', 'All tools', () => goUp('#/')), 'Last time I…'),
    items.length
      ? h('main', { class: 'log' }, ...items.map((item) =>
        h('section', { class: 'item' },
          h('a', { href: `#/last/${item.id}` }, h('small', {}, item.name), h('strong', {}, ago(item.dates[0]))),
          didButton(item, 'Did it'))))
      : h('main', { class: 'empty' },
        h('p', {}, 'Nothing here yet. Add something you do now and then, and see how long it has been.')),
    h('button', { class: 'primary add', type: 'button', onclick: add }, icon('plus'), 'New item'));
}

function renderOne(root, id, goUp) {
  const item = find(id);
  if (!item) return goUp('#/last');
  const { dates } = item;
  const days = dates.length ? daysBetween(dates[0], today()) : null;

  const change = iconButton('edit', 'Edit item', () => openForm({
    title: 'Edit item',
    submit: 'Save',
    onSubmit: (data) => { patch(id, () => ({ name: readName(data) })); refresh(); },
    onDelete: () => {
      const removed = find(id);
      save('last', all().filter((other) => other.id !== id));
      goUp('#/last');
      toast(`${removed.name} deleted`, () => { save('last', [...all(), removed]); refresh(); });
    },
  }, nameField(item.name)));

  const addDate = () => openForm({
    title: 'Add a date',
    submit: 'Add date',
    onSubmit: (data) => logDate(id, data.get('date')),
  }, dateField('Date'));

  const removeDate = (date) => {
    patch(id, (now) => ({ dates: now.dates.filter((d) => d !== date) }));
    refresh();
    toast(`${showDate(date)} removed`, () => {
      patch(id, (now) => ({ dates: withDate(now.dates, date) }));
      refresh();
    });
  };

  const average = dates.length > 1
    ? Math.round(daysBetween(dates.at(-1), dates[0]) / (dates.length - 1)) : null;

  root.replaceChildren(
    topBar(iconButton('back', 'Back to list', () => goUp('#/last')), item.name, change),
    h('main', {},
      h('div', { class: 'since' },
        days > 1
          ? h('div', {}, h('strong', {}, String(days)), 'days ago')
          : h('strong', { class: 'word' }, ago(dates[0])),
        average && h('p', {}, `Usually every ${average === 1 ? 'day' : plural(average)}`)),
      h('div', { class: 'since-actions' },
        didButton(item, 'Did it today'),
        h('button', { class: 'text', type: 'button', onclick: addDate }, 'Add another date')),
      h('ul', { class: 'history', 'aria-label': 'History' }, ...dates.map((date) =>
        h('li', {}, showDate(date), iconButton('close', `Remove ${showDate(date)}`, () => removeDate(date)))))));
}

export default {
  id: 'last',
  name: 'Last time I…',
  icon: 'clock',
  color: '#eba937',
  summary: () => {
    const n = all().length;
    return n === 0 ? 'See how long it has been' : n === 1 ? '1 item' : `${n} items`;
  },
  render: (root, [id], goUp) => (id ? renderOne(root, id, goUp) : renderList(root, goUp)),
};
