import { exportAll, h, icon, importAll, load, openForm, refresh, restoreSaved, save, toast, topBar } from './ui.js';
import counter from './tools/counter.js';
import last from './tools/last.js';
import pattern from './tools/pattern.js';
import picker from './tools/picker.js';

// To add a tool: write tools/<name>.js, import it, add it here, and list the file in sw.js.
const TOOLS = [counter, pattern, last, picker];

const root = document.getElementById('app');
let current = null;
let previous = null;

function goUp(target) {
  // Use real history when we can, so the phone's back button never loops.
  if (previous === target) history.back();
  else location.replace(target);
}

/* Backup file */

function downloadBackup() {
  const file = new Blob([JSON.stringify({ app: 'toolkit', saved: new Date().toISOString(), data: exportAll() })], { type: 'application/json' });
  const link = h('a', { href: URL.createObjectURL(file), download: `toolkit-backup-${new Date().toLocaleDateString('sv')}.json` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

async function chooseBackup(event) {
  const [file] = event.target.files;
  event.target.value = '';
  if (!file) return;
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch { /* Handled below. */ }
  if (backup?.app !== 'toolkit' || typeof backup.data !== 'object' || !backup.data) {
    return toast('That isn’t a Toolkit backup file');
  }
  openForm({
    title: 'Restore this backup?',
    submit: 'Restore',
    onSubmit: () => {
      const before = exportAll();
      if (importAll(backup.data)) toast('Backup restored', () => { importAll(before); refresh(); });
      refresh();
    },
  }, h('p', { class: 'note' }, `Saved ${new Date(backup.saved).toLocaleString()}. It replaces everything in the app now.`));
}

function renderHome() {
  root.replaceChildren(
    topBar(null, 'Toolkit'),
    h('main', { class: 'tools' }, ...TOOLS.map((tool) =>
      h('a', { class: 'tool', href: `#/${tool.id}` },
        h('span', { class: 'tool-icon', '--c': tool.color }, icon(tool.icon)),
        h('span', {}, h('strong', {}, tool.name), h('small', {}, tool.summary()))))),
    h('footer', { class: 'backup' },
      h('p', { class: 'note' }, 'Everything is saved on this phone only. Keep a backup file in case it’s ever lost.'),
      h('button', { class: 'text', type: 'button', onclick: downloadBackup }, 'Save a backup'),
      h('label', { class: 'text file-button' }, 'Restore a backup',
        h('input', { type: 'file', accept: '.json,application/json', onchange: chooseBackup }))));
}

function render() {
  const [, toolId, ...path] = location.hash.split('/');
  const tool = TOOLS.find((t) => t.id === toolId);
  document.title = tool ? `${tool.name} · Toolkit` : 'Toolkit';
  if (!tool) return renderHome();
  save('lastTool', tool.id);
  tool.render(root, path, goUp);
}

function navigate() {
  document.querySelector('dialog')?.close();
  previous = current;
  current = location.hash;
  render();
  scrollTo(0, 0);
}

await restoreSaved();

// Open straight into the last tool used.
if (!location.hash) {
  const last = TOOLS.find((t) => t.id === load('lastTool')) ?? TOOLS[0];
  history.replaceState(null, '', `#/${last.id}`);
}
addEventListener('hashchange', navigate);
addEventListener('toolkit:refresh', render);
// Redraw for changes from elsewhere, but never under an open form or a file button:
// opening the file picker leaves the app, and redrawing on return would lose the file.
const renderIfIdle = () => { if (!document.querySelector('dialog, input[type=file]')) render(); };
addEventListener('storage', renderIfIdle);
// Coming back to the app on a later day should show the right number of days.
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderIfIdle(); });
navigate();

navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').catch(() => {});
