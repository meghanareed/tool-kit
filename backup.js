// Backups: a file on the phone, or one file kept up to date in a private GitHub repository.
import { exportAll, h, importAll, load, openForm, refresh, save, toast } from './ui.js';

const FILE = 'toolkit-backup.json';
const API = 'https://api.github.com/repos/';
const WAIT = 60 * 1000; // Let a burst of changes settle first.
const GAP = 30 * 60 * 1000; // At most one automatic backup in this time.

// { repo, token, sha, print, at, tried, problem }. Kept out of backups themselves.
const link = () => load('github', null);
const update = (change) => { if (link()) save('github', { ...link(), ...change }); };

const contents = () => JSON.stringify({ app: 'toolkit', saved: new Date().toISOString(), data: exportAll() });
async function fingerprint() {
  const bytes = new TextEncoder().encode(JSON.stringify(Object.entries(exportAll()).sort(([a], [b]) => (a < b ? -1 : 1))));
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function readBackup(text) {
  try {
    const backup = JSON.parse(text);
    return backup?.app === 'toolkit' && backup.data && typeof backup.data === 'object' ? backup : null;
  } catch {
    return null;
  }
}

function restore(backup) {
  const before = exportAll();
  const done = importAll(backup.data);
  refresh();
  if (done) toast('Backup restored', () => { importAll(before); refresh(); });
}

/* A file on the phone */

function downloadBackup() {
  const a = h('a', {
    href: URL.createObjectURL(new Blob([contents()], { type: 'application/json' })),
    download: `toolkit-backup-${new Date().toLocaleDateString('sv')}.json`,
  });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

async function chooseBackup(event) {
  const [file] = event.target.files;
  if (!file) return;
  const backup = readBackup(await file.text());
  event.target.value = '';
  if (!backup) return toast('That isn’t a Toolkit backup file');
  openForm({ title: 'Restore this backup?', submit: 'Restore', onSubmit: () => restore(backup) },
    h('p', { class: 'note' }, `Saved ${showTime(backup.saved)}. It replaces everything in the app now.`));
}

/* GitHub */

class Problem extends Error {}

async function github({ repo, token }, path = '', { accept = 'application/vnd.github+json', ...options } = {}) {
  let response;
  try {
    response = await fetch(API + repo + path, {
      cache: 'no-store',
      ...options,
      headers: { Accept: accept, Authorization: `Bearer ${token}` },
    });
  } catch {
    throw Object.assign(new Problem('Couldn’t reach GitHub. Check your connection.'), { offline: true });
  }
  if (response.status === 401) throw new Problem('GitHub didn’t accept the key. It may have expired or been copied incompletely.');
  if (response.status === 403) throw new Problem('The key isn’t allowed to do that. It needs “Contents: Read and write” for this repository.');
  return response;
}

async function checkRepo(target) {
  const response = await github(target);
  if (!response.ok) throw new Problem(`Couldn’t find ${target.repo}. Check the name, and that the key covers that repository.`);
  // Backups can include whole patterns and personal notes.
  if (!(await response.json()).private) throw new Problem(`${target.repo} is public, so anyone could read your backup. Use a private repository.`);
}

// The backup's current version id on GitHub, or null when there isn't one.
async function remoteSha(target) {
  const response = await github(target, `/contents/${FILE}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Problem(`GitHub had a problem (${response.status}). Try again later.`);
  return (await response.json()).sha;
}

async function remoteBackup(target) {
  const response = await github(target, `/contents/${FILE}`, { accept: 'application/vnd.github.raw+json' });
  const backup = response.ok ? readBackup(await response.text()) : null;
  if (!backup) throw new Problem('The backup on GitHub couldn’t be read.');
  return backup;
}

const base64 = (text) => {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const CHANGED = 'The backup on GitHub was changed by another phone or browser.';

// Replaces the backup file. GitHub refuses if it isn't the version we last saw.
async function push(target, sha) {
  const print = await fingerprint();
  const response = await github(target, `/contents/${FILE}`, {
    method: 'PUT',
    body: JSON.stringify({ message: 'Update Toolkit backup', content: base64(contents()), ...(sha && { sha }) }),
  });
  if (response.status === 409 || response.status === 422) throw Object.assign(new Problem(CHANGED), { conflict: true });
  if (!response.ok) throw new Problem(response.status === 404 ? 'The key can’t save to that repository.' : `GitHub had a problem (${response.status}). Try again later.`);
  return { sha: (await response.json()).content.sha, print, at: Date.now(), problem: null, conflict: false };
}

let running = null;
function backUpNow() {
  running ??= (async () => {
    const target = link();
    if (!target) return false;
    update({ tried: Date.now() });
    try {
      const saved = await push(target, target.sha);
      if (link()?.token === target.token) update(saved);
      return true;
    } catch (error) {
      if (!(error instanceof Problem)) console.error(error);
      // Being offline is normal; it tries again later.
      if (!error.offline) update({ problem: error instanceof Problem ? error.message : 'The backup didn’t work. Try again later.', conflict: Boolean(error.conflict) });
      return false;
    }
  })().finally(() => { running = null; });
  return running;
}

let timer;
async function backUpIfNeeded() {
  clearTimeout(timer);
  timer = setTimeout(backUpIfNeeded, WAIT);
  const now = link();
  if (!now || now.conflict || document.hidden || !navigator.onLine) return;
  if (Date.now() - Math.max(now.at ?? 0, now.tried ?? 0) < GAP) return;
  if (await fingerprint() !== now.print) await backUpNow();
}
export function startBackups() {
  timer = setTimeout(backUpIfNeeded, 5000);
}
export const backupProblem = () => link()?.problem ?? null;

// The backup already on GitHub may be the only good copy, so never replace it without asking.
function chooseCopy(target, sha, backup) {
  openForm({
    title: 'There’s already a backup',
    submit: 'Restore it here',
    onSubmit: () => {
      save('github', { ...target, sha, at: Date.now(), problem: null });
      restore(backup);
    },
    second: ['Replace it with this phone', async () => {
      save('github', { ...target, sha });
      const ok = await backUpNow();
      refresh();
      toast(ok ? 'Backed up to GitHub' : 'The backup didn’t work');
    }],
  }, h('p', { class: 'note' }, `The backup on GitHub was saved ${showTime(backup.saved)}, with ${describe(backup.data)}. This phone has ${describe(exportAll())}.`));
}

const describe = (data) => {
  const parts = [['counters', 'counter'], ['patterns', 'pattern'], ['last', 'logged item'], ['lists', 'list']]
    .map(([key, name]) => [data[key]?.length ?? 0, name]).filter(([n]) => n > 0)
    .map(([n, name]) => `${n} ${name}${n === 1 ? '' : 's'}`);
  return parts.length ? parts.join(', ') : 'nothing saved';
};

async function connect(target) {
  await checkRepo(target);
  const sha = await remoteSha(target);
  if (sha) return chooseCopy(target, sha, await remoteBackup(target));
  save('github', { ...target, ...await push(target, null) });
  refresh();
  toast('Connected and backed up');
}

const showTime = (time) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function githubSection() {
  const now = link();
  const status = h('p', { class: 'note', role: 'status' });
  // Runs a task with its button off, showing any problem under it.
  const task = (label, busy, work, className = 'text') => {
    const button = h('button', { class: className, type: 'button', onclick: async () => {
      button.disabled = true;
      status.textContent = busy;
      try {
        await work();
        status.textContent = '';
      } catch (error) {
        if (!(error instanceof Problem)) console.error(error);
        status.textContent = error instanceof Problem ? error.message : 'Something went wrong. Try again.';
        if (link()?.conflict && !now.conflict) return refresh();
      }
      button.disabled = false;
    } }, label);
    return button;
  };

  if (!now) {
    const repo = h('input', { autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', placeholder: 'your-name/backups' });
    const token = h('input', { type: 'password', autocomplete: 'off', placeholder: 'github_pat_…' });
    return [
      h('p', { class: 'note' }, 'Keeps one backup file up to date in a private GitHub repository. GitHub keeps the older versions too.'),
      h('label', {}, 'Private repository', repo),
      h('label', {}, 'Key for that repository', token),
      task('Connect', 'Connecting…', async () => {
        const name = repo.value.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/(\.git)?\/*$/, '');
        if (!/^[\w.-]+\/[\w.-]+$/.test(name)) throw new Problem('Write the repository as your-name/backups.');
        if (!/^[\x21-\x7e]+$/.test(token.value.trim())) throw new Problem('Paste the key from GitHub.');
        await connect({ repo: name, token: token.value.trim() });
      }, 'primary'),
      status,
      h('details', {},
        h('summary', {}, 'How to make a key'),
        h('ol', {},
          h('li', {}, 'Open ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'GitHub’s new key page'), ' while signed in.'),
          h('li', {}, 'Give it a name, like Toolkit, and choose when it expires.'),
          h('li', {}, 'Under Repository access, choose Only select repositories and pick just your backups repository.'),
          h('li', {}, 'Under Permissions, add Contents and set it to Read and write.'),
          h('li', {}, 'Generate it, copy it, and paste it here. Don’t share it with anyone.')),
        h('p', { class: 'note' }, 'The key is saved only on this phone and is never part of a backup.')),
    ];
  }

  status.textContent = now.problem ?? '';
  return [
    h('p', {}, `Connected to ${now.repo}`),
    h('p', { class: 'note' }, now.at ? `Last backup: ${showTime(now.at)}. Changes are backed up within about half an hour while the app is open, or the next time you open it.` : 'Not backed up yet.'),
    now.conflict
      ? task('Choose which copy to keep', 'Checking…', async () => {
        const sha = await remoteSha(now);
        const target = { repo: now.repo, token: now.token };
        if (sha) chooseCopy(target, sha, await remoteBackup(now));
        else { save('github', { ...target, ...await push(target, null) }); refresh(); }
      }, 'primary')
      : task('Back up now', 'Backing up…', async () => {
        if (!await backUpNow()) throw new Problem(link()?.problem ?? 'Couldn’t reach GitHub. Check your connection.');
        refresh();
        toast('Backed up to GitHub');
      }, 'primary'),
    task('Restore from GitHub', 'Getting the backup…', async () => {
      const sha = await remoteSha(now);
      if (!sha) throw new Problem('There’s no backup on GitHub yet.');
      const backup = await remoteBackup(now);
      openForm({ title: 'Restore this backup?', submit: 'Restore', onSubmit: () => { update({ sha, problem: null, conflict: false }); restore(backup); } },
        h('p', { class: 'note' }, `Saved ${showTime(backup.saved)}, with ${describe(backup.data)}. It replaces everything in the app now.`));
    }),
    h('button', { class: 'text', type: 'button', onclick: () => {
      save('github', null);
      refresh();
      toast('Disconnected. The backup is still on GitHub.', () => { save('github', now); refresh(); });
    } }, 'Disconnect'),
    status,
  ];
}

export const backupSections = () => [
  h('section', {}, h('h2', {}, 'Automatic backup'), ...githubSection()),
  h('section', {}, h('h2', {}, 'Backup file'),
    h('p', { class: 'note' }, 'Saves everything to a file in your phone’s downloads.'),
    h('button', { class: 'text', type: 'button', onclick: downloadBackup }, 'Save a backup'),
    h('label', { class: 'text file-button' }, 'Restore a backup',
      h('input', { type: 'file', accept: '.json,application/json', onchange: chooseBackup }))),
];
