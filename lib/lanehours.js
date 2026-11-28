'use strict';
/**
 * lanehours.js — whether a quiet session moves lanes on its own (lib/live.js classify), off unless `auto`:
 * then Your Turn → Waiting after `staleH`, Waiting → Completed after `doneH`. Set from ⚙ → 列の自動移動
 * (`rally lanehours --on|--off --stale H --done H`), kept in ~/.rally/lane-hours.json.
 */
const fs = require('fs');
const path = require('path');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');

// Lanes move only when the user asks; the old thresholds remain available as an opt-in.
const AUTO = false;
const STALE_H = 24;
const DONE_H = 72;
// what ⚙ offers; the CLI takes any whole hour up to the widest window the board reads
const STALE_CHOICES = [6, 12, 24, 48];
const DONE_CHOICES = [24, 48, 72, 168];
const MAX_H = 720;

function file() { return Paths.akHome('lane-hours.json'); }

const hour = (v) => { const n = Math.round(+v); return Number.isFinite(n) && n >= 1 && n <= MAX_H ? n : null; };

/** {auto, staleH, doneH}: what was saved, else the defaults; doneH is never below staleH. */
function read() {
  const j = Fsx.readJSON(file(), null) || {};
  const staleH = hour(j.staleH) || STALE_H;
  const doneH = Math.max(hour(j.doneH) || DONE_H, staleH);
  return { auto: j.auto === true, staleH, doneH };
}

/** Save both; a Completed time below the Waiting one is refused (the Waiting lane would never fill). */
function write(staleH, doneH, auto = true) {
  const s = hour(staleH), d = hour(doneH);
  if (!s || !d) return { ok: false, error: `hours are whole numbers from 1 to ${MAX_H}` };
  if (d < s) return { ok: false, error: 'the time to Completed must not be shorter than the time to Waiting' };
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  Fsx.writeJSONAtomic(file(), { auto: !!auto, staleH: s, doneH: d });
  return { ok: true, auto: !!auto, staleH: s, doneH: d };
}

module.exports = { AUTO, STALE_H, DONE_H, STALE_CHOICES, DONE_CHOICES, MAX_H, file, read, write };
