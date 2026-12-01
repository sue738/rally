'use strict';
/**
 * opencards.js — with timed lane moves off (lib/lanehours.js) an unfinished session stays on the board however old,
 * and the board read every transcript to find them. Every one's events then sat in the scan cache (178 MB for 8,300
 * transcripts here): the resident worker went past its memory cap about once a minute, and the refreshes and the open
 * conversation's reads ran cold, queued behind each other.
 *
 * Instead the board reads its hours window plus the transcripts of the cards that were open when it last looked, kept
 * in ~/.rally/open-cards.json as {seenAt, byKey: {"agent:id": transcript}}. With the moves off, whether a quiet session
 * is open does not change with time (lib/live.js classify), only with a write, and a write brings its file into the
 * window. A file leaves the window unseen only while no board is looking: the read reaches back to the last look, and
 * to the beginning when there is none (the first read, or the moves just switched off).
 */
const fs = require('fs');
const path = require('path');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');

// a session still at work when last seen settles into its lane within a couple of minutes; the margin covers that
const MARGIN_MS = 10 * 60000;
// the last look is written at least this often (the keys are written when they change)
const SEEN_EVERY_MS = 60000;

function file() { return Paths.akHome('open-cards.json'); }

function read() {
  const j = Fsx.readJSON(file(), null);
  if (!j || !j.byKey || typeof j.byKey !== 'object') return { seenAt: 0, byKey: {} };
  const byKey = {};
  for (const [k, f] of Object.entries(j.byKey)) if (typeof f === 'string' && f) byKey[k] = f;
  return { seenAt: +j.seenAt || 0, byKey };
}

/** From when to read: the window, reaching back to the last look; undefined (every transcript) when there was none. */
function since(store, windowFrom) {
  if (!store.seenAt) return undefined;
  return Math.min(windowFrom, store.seenAt - MARGIN_MS);
}

function files(store) { return Object.values(store.byKey); }

/**
 * After a read of every agent: the cards open now, by the lane the transcript gives (lib/live.js), not idle. One you
 * closed stays listed (it is read as a closed card anyway, lib/board/state.js DONE_KEEP), so that reopening it brings it
 * back. A key this read did not see is kept while its transcript is there.
 */
function update(store, sessions, cards, now = Date.now()) {
  const fileOf = new Map();
  for (const s of sessions) if (s && s.file) fileOf.set(s.agent + ':' + s.id, s.file);
  const byKey = {};
  for (const [k, f] of Object.entries(store.byKey)) {
    if (fileOf.has(k)) continue;                   // seen: decided by its card below
    try { if (fs.statSync(f).isFile()) byKey[k] = f; } catch (e) { /* gone */ }
  }
  for (const c of cards) {
    const k = c.agent + ':' + c.id, f = fileOf.get(k);
    if (f && c.column !== 'idle') byKey[k] = f;
  }
  const same = Object.keys(byKey).length === Object.keys(store.byKey).length && Object.entries(byKey).every(([k, f]) => store.byKey[k] === f);
  if (same && now - store.seenAt < SEEN_EVERY_MS) return false;
  try {
    fs.mkdirSync(path.dirname(file()), { recursive: true });
    Fsx.writeJSONAtomic(file(), { seenAt: now, byKey }, undefined, 0);
  } catch (e) { return false; }   // not written: the next read reaches back further, nothing is lost
  return true;
}

module.exports = { MARGIN_MS, file, read, since, files, update };
