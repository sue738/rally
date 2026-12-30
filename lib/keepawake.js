'use strict';
/**
 * keepawake.js — while any card is in the 'working' column, hold the Mac awake with
 * `caffeinate`, so a background session isn't cut off by the lid closing or display sleep.
 * Off by default (⚙ → 新規起動を待たせる → スリープさせない). lib/board/state.js calls
 * maintain() on every refresh with whether anything is working right now.
 *
 * Each assertion is given a bounded lifetime (TTL_S) instead of being tracked forever: as long
 * as refreshes keep coming (every few seconds while the app is open), a fresh one is spawned
 * well before the old one's timer runs out. If Rally quits or crashes, no one renews it, and
 * the held assertion simply expires on its own within TTL_S — nothing is left running forever.
 */
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const Paths = require('./paths.js');

const TTL_S = 600; // renewed well before this if work is still going; expires alone if Rally stops asking
const RENEW_AFTER_S = 180; // re-spawn once the current one has this little life left, to avoid a gap

function pidFile() { return Paths.akHome('caffeinate.pid'); }

function alive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return false; }
}

function readPid() {
  try { return +fs.readFileSync(pidFile(), 'utf8').trim() || null; } catch (e) { return null; }
}

function remainingS(pid) {
  // ps's etime isn't the assertion's remaining TTL, only how long the process has run;
  // TTL_S minus that is an estimate good enough to decide whether to renew early.
  try {
    const out = execFileSync('ps', ['-o', 'etimes=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 });
    const ran = +String(out).trim();
    return Number.isFinite(ran) ? TTL_S - ran : 0;
  } catch (e) { return 0; }
}

function stop() {
  const pid = readPid();
  if (alive(pid)) { try { process.kill(pid, 'SIGTERM'); } catch (e) { /* already gone */ } }
  try { fs.unlinkSync(pidFile()); } catch (e) { /* wasn't there */ }
}

function start() {
  const child = spawn('caffeinate', ['-i', '-s', '-t', String(TTL_S)], { detached: true, stdio: 'ignore' });
  child.unref();
  if (child.pid) { try { fs.mkdirSync(path.dirname(pidFile()), { recursive: true }); fs.writeFileSync(pidFile(), String(child.pid)); } catch (e) { /* best effort */ } }
}

/** Call on every state refresh. anyWorking: whether a card is in the 'working' column right now. */
function maintain(anyWorking) {
  const pid = readPid();
  if (!anyWorking) { if (alive(pid)) stop(); return; }
  if (!alive(pid) || remainingS(pid) <= RENEW_AFTER_S) start();
}

module.exports = { TTL_S, maintain, stop, pidFile };
