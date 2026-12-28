'use strict';
/** Resume a stopped, personal session after an explicit five-hour usage rejection. */
const fs = require('fs');
const path = require('path');
const Env = require('./env.js');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');
const Queue = require('./queue.js');
const Limits = require('./limits.js');
const Dispatch = require('./dispatch.js');

const GRACE_MS = 60000;
const MAX_AGE_MS = 24 * 3600000;
const TEXT = 'The five-hour usage limit has reset. Continue the interrupted task in this session. Check the current work first and avoid repeating completed actions.';
const file = () => Env.get('RATE_RESUME') || Paths.akDir('rate-resume.json');

function tail(file, bytes = 256 * 1024) {
  try {
    const fd = fs.openSync(file, 'r');
    try {
      const size = fs.fstatSync(fd).size, start = Math.max(0, size - bytes);
      const buf = Buffer.alloc(size - start);
      fs.readSync(fd, buf, 0, buf.length, start);
      const lines = buf.toString('utf8').split('\n');
      if (start) lines.shift();
      return lines;
    } finally { fs.closeSync(fd); }
  } catch (e) { return []; }
}

function codexReset(limits, at) {
  if (!limits || !limits.fiveHour || !limits.week || !Number.isFinite(limits.at)
    || Math.abs(limits.at - at) > 10 * 60000 || limits.fiveHour.used < 99 || limits.week.used >= 99) return 0;
  const reset = limits.fiveHour.resetsAt;
  return Number.isFinite(reset) && reset > at && reset <= at + 6 * 3600000 ? reset : 0;
}

/** A later turn or answer supersedes the rejected turn, including a native auto-resume. */
function detect(session, limits, now = Date.now(), allowUnresolved = false) {
  if (!session || !['claude', 'codex'].includes(session.agent)) return null;
  let hit = null;
  for (const line of tail(session.file)) {
    if (!line || !/rate_limit|usage_limit_exceeded|task_started|task_complete|"type":"user"|"type":"assistant"/.test(line)) continue;
    let e; try { e = JSON.parse(line); } catch (x) { continue; }
    const at = Date.parse(e.timestamp);
    if (!Number.isFinite(at)) continue;
    if (session.agent === 'claude') {
      const q = e.quotaLimits;
      if (e.type === 'assistant' && e.isApiErrorMessage === true && e.error === 'rate_limit'
        && q && q.status === 'rejected' && q.rateLimitType === 'five_hour') {
        const reset = Number(q.resetsAt) * 1000;
        hit = Number.isFinite(reset) && reset > at && reset <= at + 6 * 3600000 ? { at, reset } : null;
      } else if (hit && (e.type === 'assistant' || (e.type === 'user' && !e.isMeta))) hit = null;
    } else {
      const p = e.payload || {};
      if (e.type === 'event_msg' && p.type === 'task_complete' && p.error && p.error.codex_error_info === 'usage_limit_exceeded') {
        const reset = codexReset(limits, at);
        hit = reset || allowUnresolved ? { at, reset } : null;
      } else if (hit && ((e.type === 'event_msg' && (p.type === 'task_started' || p.type === 'task_complete'))
        || (e.type === 'response_item' && p.type === 'message' && p.role === 'user'))) hit = null;
    }
  }
  return hit && now - hit.at <= MAX_AGE_MS ? hit : null;
}

// a transcript that has not moved says what it said last time: read and parsed anew for every card on every refresh,
// these tails cost about a second each time
const seen = new Map();
function detectCached(session, limits, now) {
  let st = null;
  try { st = fs.statSync(session.file); } catch (e) { return detect(session, limits, now, true); }
  const sig = `${st.mtimeMs}:${st.size}:${limits ? JSON.stringify(limits) : ''}`;
  let c = seen.get(session.file);
  if (!c || c.sig !== sig) { c = { sig, hit: detect(session, limits, now, true) }; seen.set(session.file, c); }
  return c.hit && now - c.hit.at <= MAX_AGE_MS ? c.hit : null;
}

/**
 * Why this card's session cannot take a continuation now ('' when it can). A background session whose turn has ended is
 * at rest whatever its process says: a shell or a subagent it left running keeps `claude agents` at busy for as long as
 * that runs, and the refusal ended the turn, so nothing else would restart it (11-28: one such session was never
 * scheduled and sat for two hours past its reset). The drain hands the message to it as it runs. A session open in a
 * terminal is its owner's.
 */
function unrested(c) {
  if (c.column === 'done') return 'done';
  if (c.permAsk) return 'asking';
  if (c.alive) {
    if (!(c.agent === 'claude' && c.aliveKind === 'background')) return 'terminal';
    if (c.aliveStatus !== 'idle' && !c.turnEnded) return 'busy';
  }
  return c.column === 'working' ? 'working' : '';
}
// left alone for these, a stop is still Rally's to continue once the session is at rest — after its reset too
const WAITED = new Set(['busy', 'working', 'asking']);

/** One line in app.log for what was decided about a stop: silence is what cost the two hours. */
function note(c, hit, why, now) {
  try {
    require('./bgtasks.js').appLog({ ev: 'rate-resume', id: String(c.id).slice(0, 8), agent: c.agent, why, kind: c.aliveKind || null, status: c.aliveStatus || null,
      column: c.column || null, turnEnded: !!c.turnEnded, resetIn: hit && hit.reset ? Math.round((hit.reset - now) / 1000) : null });
  } catch (e) { /* no log */ }
}

/** Called before the regular queue drain, so a native or manual continuation cancels its scheduled send. */
function sync(cards, sessions, live, now = Date.now()) {
  if (!live) return;
  const byKey = new Map(sessions.map((s) => [`${s.agent}:${s.id}`, s]));
  let codex, any;
  const held = () => any !== undefined ? any : (any = Queue.read().some((i) => i.autoResume));
  for (const c of cards) {
    if (!['claude', 'codex'].includes(c.agent) || c.subagent || c.headless
      || !Dispatch.UUID.test(c.id)) continue;
    const key = `${c.agent}:${c.id}`, session = byKey.get(key);
    if (!session || !path.isAbsolute(session.project)) continue;
    if (c.agent === 'codex' && codex === undefined) codex = Limits.codex({ raw: true }) || null;
    const hit = detectCached(session, c.agent === 'codex' ? codex : null, now);
    // nothing hit and nothing held for any session: no lock, no files to read
    if (!hit && !held()) continue;
    try {
      Queue.withLock(() => {
        const items = Queue.read();
        const saved = Fsx.readJSON(file(), { byId: {} });
        const byId = saved && saved.byId && typeof saved.byId === 'object' ? saved.byId : {};
        const old = byId[key];
        const queued = items.find((i) => i.autoResume && i.agent === c.agent && i.id === c.id);
        const otherPending = items.some((i) => !i.autoResume && i.agent === c.agent && i.id === c.id);
        const why = !hit ? 'continued' : otherPending ? 'message' : unrested(c);
        if (queued) {
          if ((why || queued.limitAt !== hit.at) && !queued.claim && !queued.relay) {
            Queue.write(items.filter((i) => i !== queued));
            byId[key] = { at: queued.limitAt, status: 'cancelled', why: why || 'another' };
            Fsx.writeJSONAtomic(file(), { byId });
            note(c, hit, 'cancelled: ' + (why || 'another'), now);
          }
          return;
        }
        // scheduled or cancelled before: one stop is never continued twice
        if (!hit || old && old.at === hit.at && old.status !== 'left') return;
        // A newly installed Rally must not wake an old session whose reset was hours ago: a stop first seen after its
        // reset is left. One seen in time that was only not at rest yet is continued when it is.
        const seen = old && old.at === hit.at && WAITED.has(old.why);
        const left = !hit.reset ? 'no-reset' : hit.reset + GRACE_MS <= now && !seen ? 'late' : why;
        if (left) {
          // why it was left, once (the marker keeps it across refreshes and restarts)
          if (!(old && old.at === hit.at && old.why === left)) {
            byId[key] = { at: hit.at, status: 'left', why: left };
            Fsx.writeJSONAtomic(file(), { byId });
            note(c, hit, left, now);
          }
          return;
        }
        // The queue item and marker survive app restarts. A second refresh never sends this rejection twice.
        const item = { key: `limit-${c.agent}-${c.id}-${hit.at}`, agent: c.agent, id: c.id,
          text: TEXT, dir: session.project, at: now, retryAt: hit.reset + GRACE_MS,
          ...(c.agent === 'codex' ? { whenFree: true, ours: true } : {}), autoResume: true, limitAt: hit.at };
        Queue.write([...items, item]);
        byId[key] = { at: hit.at, status: 'scheduled' };
        Fsx.writeJSONAtomic(file(), { byId });
        note(c, hit, 'scheduled', now);
      });
    } catch (e) { /* the next refresh may try again */ }
  }
}

module.exports = { detect, codexReset, sync, unrested, GRACE_MS, file };
