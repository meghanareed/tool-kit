import { h, icon, iconButton, load, restoreSaved, save, topBar } from './ui.js';
import { backupProblem, backupSections, startBackups } from './backup.js';
import { UPDATED, VERSION } from './version.js';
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

function renderHome() {
  root.replaceChildren(...[
    topBar(null, 'Toolkit', iconButton('settings', 'Settings', () => { location.hash = '#/settings'; })),
    backupProblem() && h('a', { class: 'warning', href: '#/settings' }, 'Your backup needs attention'),
    h('main', { class: 'tools' }, ...TOOLS.map((tool) =>
      h('a', { class: 'tool', href: `#/${tool.id}` },
        h('span', { class: 'tool-icon', '--c': tool.color }, icon(tool.icon)),
        h('span', {}, h('strong', {}, tool.name), h('small', {}, tool.summary()))))),
  ].filter(Boolean));
}

function renderSettings() {
  root.replaceChildren(
    topBar(iconButton('back', 'Back to tools', () => goUp('#/')), 'Settings'),
    h('main', { class: 'settings' },
      ...backupSections(),
      h('section', {}, h('h2', {}, 'About'),
        h('p', {}, `Toolkit version ${VERSION}`),
        h('p', { class: 'note' }, `Updated ${new Date(UPDATED).toLocaleDateString(undefined, { timeZone: 'UTC', dateStyle: 'medium' })}. Updates download when you open the app and show the next time you open it.`))));
}

function render() {
  const [, toolId, ...path] = location.hash.split('/');
  const tool = TOOLS.find((t) => t.id === toolId);
  document.title = tool ? `${tool.name} · Toolkit` : 'Toolkit';
  if (toolId === 'settings') return renderSettings();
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
const renderIfIdle = () => { if (!document.querySelector('dialog, input[type=file], .settings')) render(); };
addEventListener('storage', renderIfIdle);
// Coming back to the app on a later day should show the right number of days.
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderIfIdle(); });
navigate();

startBackups();
navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').catch(() => {});
