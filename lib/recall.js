/**
 * recall.js — what the launcher (lib/launcher/) searches while you type: one small entry per session of the last
 * month, its title, folder, time and the words you said in it. Built here from the board's own state and the
 * transcripts, no model; the page filters it in memory, so a key press reads no file.
 *
 * The words are kept per transcript with how far it was read, so a build reads only what was appended. A build stops
 * reading at `budgetMs` and the next one goes on; what it has not reached yet is listed by its title alone.
 */
'use strict';
const fs = require('fs');
const Env = require('./env.js');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');
const SessionIndex = require('./sessionIndex.js');
const { textOf } = require('./search.js');

const SAID_CHARS = 3000;          // of one session: its first message and the latest ones
const EACH_CHARS = 300;
const BUDGET_MS = 6000;
const CHUNK = 1 << 20;
const MAX_LINE = 1 << 20;         // a longer line is a whole request or an image, not something you typed

const itemsPath = () => Env.get('LAUNCHER') || Paths.akDir('launcher.json');
const saidPath = () => `${itemsPath()}.said`;

/** The words you typed on one transcript line, or ''. Pure. */
function typed(line) {
  if (!line.includes('"type":"user"') || line.includes('"type":"tool_result"')) return '';
  let e; try { e = JSON.parse(line); } catch (x) { return ''; }
  if (e.type !== 'user' || e.isSidechain || e.isMeta || e.isCompactSummary) return '';
  const t = textOf(e)
    .replace(/<(system-reminder|task-notification|local-command-caveat|command-name|command-message|local-command-stdout)>[\s\S]*?<\/\1>/g, ' ')
    .replace(/^\[(?:Rally|AgentKanban)\][^\n]*\n+/, '')
    .replace(/\s+/g, ' ').trim();
  return t && !t.startsWith('<') && !t.startsWith('[Request interrupted') ? t.slice(0, EACH_CHARS) : '';
}

/** The complete lines of `file` from byte `from`: calls `each`, returns where the last complete line ended. */
function readLines(file, from, each) {
  const fd = fs.openSync(file, 'r');
  try {
    const buf = Buffer.alloc(CHUNK);
    let at = from, done = from, rest = Buffer.alloc(0), over = false;
    for (;;) {
      const n = fs.readSync(fd, buf, 0, CHUNK, at);
      if (!n) return done;
      at += n;
      let part = rest.length ? Buffer.concat([rest, buf.subarray(0, n)]) : buf.subarray(0, n);
      let i = part.indexOf(10);
      while (i >= 0) {
        if (!over) each(part.toString('utf8', 0, i));
        over = false;
        done = at - (part.length - i - 1);
        part = part.subarray(i + 1);
        i = part.indexOf(10);
      }
      if (part.length > MAX_LINE) { over = true; part = part.subarray(0, 0); }
      rest = Buffer.from(part);
    }
  } finally { fs.closeSync(fd); }
}

/** What was said in `file`, going on from what `was` read of it. */
function saidIn(file, size, was) {
  const go = was && was.at <= size ? was : { at: 0, first: '', said: '' };
  let { first, said } = go;
  const at = readLines(file, go.at, (line) => {
    const t = typed(line);
    if (!t) return;
    if (!first) first = t;
    else said = `${said}\n${t}`.slice(-(SAID_CHARS - EACH_CHARS));
  });
  return { at, size, first, said };
}

/**
 * Read the board's sessions and write the entries. @returns {{items: Array, pending: number}} newest first;
 * `pending`: transcripts not read yet. `opts.cards`, `opts.fileOf`, `opts.budgetMs`: stand-ins (tests).
 */
function build(opts = {}) {
  const Route = require('./route.js');
  // (who is running is not asked: nothing here depends on it, and `claude agents` takes a second)
  const cards = (opts.cards || Route.boardState({ ...opts, alive: false }).cards).filter(Route.eligible).sort((a, b) => (b.lastT || 0) - (a.lastT || 0));
  const fileOf = opts.fileOf || ((c) => (SessionIndex.lookup('claude', c.id) || {}).file);
  const kept = Fsx.readJSON(saidPath(), null) || {};
  const next = {};
  const until = Date.now() + (opts.budgetMs == null ? BUDGET_MS : opts.budgetMs);
  const items = [];
  let pending = 0;
  for (const c of cards) {
    const file = fileOf(c);
    let s = file ? kept[file] : null;
    if (file) {
      let size = -1;
      try { size = fs.statSync(file).size; } catch (e) { size = -1; }
      if (size >= 0 && (!s || s.size !== size)) {
        if (Date.now() < until) { try { s = saidIn(file, size, s); } catch (e) { /* listed by its title */ } } else pending++;
      }
      if (s) next[file] = s;
    }
    const last = c.last || {};
    const title = String(c.title || (s && s.first) || last.first || last.human || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!title) continue;
    items.push({ id: c.id, title, dir: c.project || '', t: c.lastT || 0, said: s ? `${s.first}\n${s.said}`.trim() : '' });
  }
  Fsx.writeJSONAtomic(saidPath(), next, 0o600, 0);
  Fsx.writeJSONAtomic(itemsPath(), { items }, 0o600, 0);
  return { items, pending };
}

/** The entries of the last build, without reading anything else. */
const cached = () => { const j = Fsx.readJSON(itemsPath(), null); return { items: Array.isArray(j && j.items) ? j.items : [] }; };

module.exports = { build, cached, typed, saidIn, itemsPath };
