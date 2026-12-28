import { h, icon, load, save, topBar } from './ui.js';
import counter from './tools/counter.js';

// To add a tool: write tools/<name>.js, import it, add it here, and list the file in sw.js.
const TOOLS = [counter];

const root = document.getElementById('app');
let current = null;
let previous = null;

function goUp(target) {
  // Use real history when we can, so the phone's back button never loops.
  if (previous === target) history.back();
  else location.replace(target);
}

function renderHome() {
  root.replaceChildren(
    topBar(null, 'Toolkit'),
    h('main', { class: 'tools' }, ...TOOLS.map((tool) =>
      h('a', { class: 'tool', href: `#/${tool.id}` },
        h('span', { class: 'tool-icon' }, icon(tool.icon)),
        h('span', {}, h('strong', {}, tool.name), h('small', {}, tool.summary()))))));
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

// Open straight into the last tool used.
if (!location.hash) {
  const last = TOOLS.find((t) => t.id === load('lastTool')) ?? TOOLS[0];
  history.replaceState(null, '', `#/${last.id}`);
}
addEventListener('hashchange', navigate);
addEventListener('toolkit:refresh', render);
// Another tab changed something; don't redraw underneath an open dialog.
addEventListener('storage', () => { if (!document.querySelector('dialog')) render(); });
navigate();

navigator.storage?.persist?.();
navigator.serviceWorker?.register('sw.js').catch(() => {});
