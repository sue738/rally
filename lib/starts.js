'use strict';
/**
 * starts.js — new sessions held until a picked time (新規 の あとで).
 *
 * The 新規 screen's あとで picks a time, and the start is kept here (~/.rally/starts.json) with everything it
 * was asked with. The first refresh after that time makes it (lib/board/state.js), as `rally run` would then
 * (lib/start.js begin). Rally has to be open: one whose time passed while it was closed starts when it is next
 * open. A start is made once. One the CLI did not take stays in the list with the CLI's own words; so does one
 * whose refresh died half-way, and one the CLI has not answered — a second try by itself could be a second
 * session. They wait for a person: 今すぐ開始 again, or 取り消す.
 */
const fs = require('fs');
const Env = require('./env.js');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');
const Dispatch = require('./dispatch.js');
const { t: tr } = require('./i18n.js');

const MAX_TEXT = 20000;
const MAX_ITEMS = 20;
// a refresh's claim on a start: longer than any start takes, short enough not to strand one for good
const CLAIM_MS = 120000;
// a refresh is the app's one-shot `state`, killed at 60 s, and held messages go out in it too (lib/queue.js):
// a second start is begun only this soon after the refresh's first (a claude start waits up to 6 s for its answer)
const NEXT_WITHIN_MS = 8000;
const LOCK_WAIT_MS = 5000;
const LOCK_STALE_MS = 10000;

function file() { return Env.get('STARTS') || Paths.akDir('starts.json'); }

function read() {
  const j = Fsx.readJSON(file(), null);
  return Array.isArray(j && j.items) ? j.items : [];
}
function write(items) { Fsx.writeJSONAtomic(file(), { items }); }
function withLock(fn) { return Fsx.withLock(file(), fn, { waitMs: LOCK_WAIT_MS, staleMs: LOCK_STALE_MS }); }

const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
const claimed = (i, now) => !!(i.claim && now - i.claim.at < CLAIM_MS);
/** Not started by itself any more: it was tried, or may have been. */
const stopped = (i) => !!(i.error || i.unsure);
const interrupted = () => tr('起動の途中で中断しました。始まっていないか作業中の列で確かめてから、もう一度開始してください');
const unanswered = (agent) => tr('起動を頼みましたが、{agent} からまだ「始めた」という返事がありません。作業中の列にカードが出ていなければ、始まっていません', { agent });

/**
 * Hold one start until `sendAt` (ms since 1970). Everything a start can be refused for before the CLI is
 * run is refused now, while the person is there to read it: the agent, the options, the folder, the time.
 * @returns {{key: string, sendAt: number, held: number}}
 */
function add({ agent, text, dir, model, effort, chrome, mode, worktree, attachments, sendAt }) {
  const t = String(text || '').trim().slice(0, MAX_TEXT);
  const at = Number(sendAt);
  if (!(Number.isFinite(at) && at > Date.now())) throw new Error(tr('開始する時刻が過ぎています。時刻を選び直してください'));
  const d = String(dir || '');
  // the command it will be: a bad agent, an empty text or an option the agent does not take is said here
  Dispatch.buildCommand({ agent, text: t, dir: d || undefined, model, effort, chrome: !!chrome, mode: mode || undefined, worktree: !!worktree });
  if (d) {
    let st = null;
    try { st = fs.statSync(d); } catch (e) { throw new Error(`directory not found: ${d}`); }
    if (!st.isDirectory()) throw new Error(`not a directory: ${d}`);
  }
  const files = (Array.isArray(attachments) ? attachments : []).filter((f) => typeof f === 'string' && f).slice(0, 20);
  return withLock(() => {
    const items = read();
    if (items.length >= MAX_ITEMS) throw new Error(tr('予約できる起動は {n} 件までです。どれかを取り消すか、始まるのを待ってください', { n: MAX_ITEMS }));
    const item = { key: newKey(), agent, text: t, dir: d, model: String(model || ''), effort: String(effort || ''), chrome: !!chrome, mode: String(mode || ''), worktree: !!worktree,
      attachments: files, sendAt: at, at: Date.now() };
    items.push(item);
    write(items);
    return { key: item.key, sendAt: at, held: items.length };
  });
}

/** Take one back. One being started right now is not taken: it is going anyway. */
function remove({ key }) {
  return withLock(() => {
    const now = Date.now();
    const items = read();
    const k = items.findIndex((i) => i.key === key);
    if (k < 0) return { removed: 0 };
    if (claimed(items[k], now)) return { removed: 0, claimed: true };
    const [item] = items.splice(k, 1);
    write(items);
    return { removed: 1, item };
  });
}

/** For the board's state: what is held, the next to start first. `going`: a refresh is starting it now. */
function forState(now = Date.now()) {
  // the text as the 新規 box can hold it (4000): the page puts it back there when one is taken back
  return read().map((i) => ({ key: i.key, agent: i.agent, text: String(i.text || '').slice(0, 4000), dir: i.dir, model: i.model || '', effort: i.effort || '', chrome: !!i.chrome, mode: i.mode || '', worktree: !!i.worktree,
    attachments: i.attachments || [], sendAt: i.sendAt, at: i.at,
    ...(i.error ? { error: i.error, failedAt: i.failedAt || 0 } : {}), ...(i.unsure ? { unsure: true } : {}), ...(claimed(i, now) ? { going: true } : {}) }))
    .sort((a, b) => a.sendAt - b.sendAt);
}

/** Start one claimed item and write what came of it: gone when it started, kept with the reason when it did not. */
function make(i, token, begin) {
  let r = null;
  try { r = begin({ agent: i.agent, text: i.text, dir: i.dir || undefined, model: i.model || undefined, effort: i.effort || undefined, chrome: !!i.chrome, mode: i.mode || undefined, worktree: !!i.worktree, attachments: i.attachments || [] }); }
  catch (e) { r = { error: String(e && e.message || 'error').slice(0, 300) }; }
  // claude --bg is still at it and has not said `backgrounded`: asked, not known to have started (as `rally run` says)
  const silent = !r.error && r.bg && !Dispatch.saidStarted(r.log);
  const error = r.error ? String(r.error).slice(0, 600) : silent ? unanswered(i.agent) : '';
  try {
    withLock(() => {
      const items = read();
      const k = items.findIndex((x) => x.key === i.key && x.claim && x.claim.token === token);
      if (k < 0) return;
      if (!error) items.splice(k, 1);
      else { const x = items[k]; delete x.claim; x.error = error; x.failedAt = Date.now(); if (silent) x.unsure = true; if (r.log) x.log = r.log; }
      write(items);
    });
  } catch (e) { /* the claim runs out: it then reads as interrupted, never as not started */ }
  return error ? { key: i.key, agent: i.agent, error, ...(r.log ? { log: r.log } : {}) } : { key: i.key, agent: i.agent, pid: r.pid, log: r.log };
}

/**
 * Start what is due. Each is claimed under the lock before it is started, and its outcome is written as soon as
 * it is known (the refresh may be killed mid-way): a claim that ran out means a refresh died while starting it,
 * so it is kept as interrupted and not started again.
 * `opts.begin`: the start itself (tests); `opts.now`.
 * @returns {{started: Array, failed: Array, held: number}}
 */
function drain(opts = {}) {
  const begin = opts.begin || require('./start.js').begin;
  const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const started = [], failed = [];
  const t0 = Date.now();
  for (let n = 0; ; n++) {
    if (n && Date.now() - t0 > NEXT_WITHIN_MS) break;
    let mine = null;
    try {
      mine = withLock(() => {
        const now = opts.now || Date.now();
        const items = read();
        let dirty = false, pick = null;
        for (const i of items) {
          if (i.claim && !claimed(i, now)) { delete i.claim; i.error = interrupted(); i.unsure = true; i.failedAt = now; dirty = true; failed.push({ key: i.key, agent: i.agent, error: i.error }); continue; }
          if (pick || i.claim || stopped(i) || !(i.sendAt <= now)) continue;
          i.claim = { token, at: now };
          pick = { ...i };
          dirty = true;
        }
        if (dirty) write(items);
        return pick;
      });
    } catch (e) { break; }   // locked: the next refresh starts it
    if (!mine) break;
    const r = make(mine, token, begin);
    (r.error ? failed : started).push(r);
  }
  return { started, failed, held: read().length };
}

/**
 * Start one now, whatever its time (今すぐ開始) — also one that was tried and did not start.
 * @returns {{ok: true, pid, log}|{error}|{claimed: true}} claimed: a refresh is starting it this moment.
 */
function startNow({ key }, opts = {}) {
  const begin = opts.begin || require('./start.js').begin;
  const token = `now-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const mine = withLock(() => {
    const now = Date.now();
    const items = read();
    const x = items.find((i) => i.key === key);
    if (!x) return null;
    if (claimed(x, now)) return { claimed: true };
    delete x.error; delete x.unsure; delete x.failedAt; delete x.log;
    x.claim = { token, at: now };
    write(items);
    return { item: { ...x } };
  });
  if (!mine) return { error: tr('その予約はもうありません(始まったか、取り消されています)') };
  if (mine.claimed) return { claimed: true };
  const r = make(mine.item, token, begin);
  return r.error ? { error: r.error, ...(r.log ? { log: r.log } : {}) } : { ok: true, pid: r.pid, log: r.log };
}

module.exports = { MAX_ITEMS, CLAIM_MS, file, read, write, add, remove, forState, drain, startNow, stopped };
