'use strict';
/**
 * resourceguard.js — hold off starting a brand-new background session when the Mac is
 * thermally throttled, its CPUs are busy, or memory is tight. Off by default (⚙ → 資源の
 * 様子を見て). Resuming or replying to a session already running is never held back — only
 * dispatch.js's session-less (new) start calls waitIfNeeded().
 *
 * The level (0 normal .. 3 critical) is read without sudo or a compiled helper, from three
 * plain commands/APIs already available to Node:
 *   - thermal: `pmset -g therm`'s CPU_Speed_Limit (100 = not throttled; macOS itself only
 *     lowers this once it is actually throttling, so this signal is coarser — and later — than
 *     ProcessInfo.thermalState, but needs no extra binary).
 *   - cpu: os.loadavg()[0] / core count (1-minute load per core).
 *   - memory: vm_stat's free+inactive pages over total (an estimate of what's not pinned).
 * The overall level is the worst of the three.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');

const SENSITIVITIES = ['soft', 'normal', 'hard'];
// the level (0-3) at which each sensitivity starts holding a new start back
const HOLD_AT = { soft: 1, normal: 2, hard: 3 };
const DEFAULT = { enabled: false, sensitivity: 'normal', keepAwake: false };
const MAX_WAIT_MS = 60000; // never hold a new start back for more than this
const POLL_MS = 3000;

function file() { return Paths.akHome('resource-guard.json'); }
function logFile() { return Paths.akHome('resource-guard.log'); }

function read() {
  const j = Fsx.readJSON(file(), null) || {};
  const sensitivity = SENSITIVITIES.includes(j.sensitivity) ? j.sensitivity : DEFAULT.sensitivity;
  return { enabled: j.enabled === true, sensitivity, keepAwake: j.keepAwake === true };
}

function write({ enabled, sensitivity, keepAwake } = {}) {
  const cur = read();
  const next = {
    enabled: enabled == null ? cur.enabled : !!enabled,
    sensitivity: sensitivity == null ? cur.sensitivity : (SENSITIVITIES.includes(sensitivity) ? sensitivity : null),
    keepAwake: keepAwake == null ? cur.keepAwake : !!keepAwake,
  };
  if (next.sensitivity == null) return { ok: false, error: `sensitivity must be one of ${SENSITIVITIES.join(', ')}` };
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  Fsx.writeJSONAtomic(file(), next);
  return { ok: true, ...next };
}

/** CPU_Speed_Limit from `pmset -g therm`, or null if the line is missing (not available on all Macs). */
function speedLimit() {
  let out;
  try { out = execFileSync('pmset', ['-g', 'therm'], { encoding: 'utf8', timeout: 2000 }); } catch (e) { return null; }
  const m = /CPU_Speed_Limit\s*=\s*(\d+)/.exec(out || '');
  return m ? +m[1] : null;
}

function thermalLevel() {
  const lim = speedLimit();
  if (lim == null || lim >= 100) return 0;
  if (lim >= 66) return 1;
  if (lim >= 33) return 2;
  return 3;
}

function cpuLevel() {
  const n = Math.max(os.cpus().length, 1);
  const busy = os.loadavg()[0] / n;
  if (busy < 0.85) return 0;
  if (busy < 1.3) return 1;
  if (busy < 2.0) return 2;
  return 3;
}

/** Free-memory ratio (free + inactive over total pages), or null if vm_stat's output cannot be read. */
function memFreeRatio() {
  let out;
  try { out = execFileSync('vm_stat', [], { encoding: 'utf8', timeout: 2000 }); } catch (e) { return null; }
  const page = /page size of (\d+) bytes/.exec(out || '');
  const pageSize = page ? +page[1] : 4096;
  const grab = (label) => { const m = new RegExp(label + ':\\s*(\\d+)').exec(out); return m ? +m[1] : 0; };
  const free = grab('Pages free'), inactive = grab('Pages inactive');
  const active = grab('Pages active'), wired = grab('Pages wired down'), compressed = grab('Pages occupied by compressor');
  const total = free + inactive + active + wired + compressed;
  if (!total) return null;
  return (free + inactive) / total;
}

function memLevel() {
  const r = memFreeRatio();
  if (r == null) return 0; // can't read it: don't let an unreadable signal hold anything back
  if (r > 0.20) return 0;
  if (r > 0.12) return 1;
  if (r > 0.06) return 2;
  return 3;
}

/** The worst of the three signals, 0 (normal) to 3 (critical). */
function level() {
  return Math.max(thermalLevel(), cpuLevel(), memLevel());
}

function shouldHold(lvl, sensitivity) {
  return lvl >= (HOLD_AT[sensitivity] ?? HOLD_AT.normal);
}

function appendLog(entry) {
  try {
    fs.mkdirSync(path.dirname(logFile()), { recursive: true });
    fs.appendFileSync(logFile(), JSON.stringify({ t: Date.now(), ...entry }) + '\n');
  } catch (e) { /* the log is a convenience */ }
}

/**
 * Block (synchronously) while the resource level stays at or above the configured threshold,
 * up to MAX_WAIT_MS, then return regardless — a new start is never held back forever. A no-op
 * when the guard is off. Uses the same blocking-sleep style as dispatch.js's own outcome().
 */
function waitIfNeeded({ label, sleepMs } = {}) {
  const cfg = read();
  if (!cfg.enabled) return { held: false };
  const sleep = sleepMs || ((ms) => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); });
  let waited = 0;
  let lvl = level();
  if (!shouldHold(lvl, cfg.sensitivity)) return { held: false, level: lvl };
  appendLog({ ev: 'hold', label, level: lvl, sensitivity: cfg.sensitivity });
  while (shouldHold(lvl, cfg.sensitivity) && waited < MAX_WAIT_MS) {
    sleep(POLL_MS);
    waited += POLL_MS;
    lvl = level();
  }
  appendLog({ ev: shouldHold(lvl, cfg.sensitivity) ? 'gave-up' : 'resumed', label, level: lvl, waitedMs: waited });
  return { held: true, level: lvl, waitedMs: waited };
}

module.exports = { SENSITIVITIES, DEFAULT, HOLD_AT, file, read, write, level, thermalLevel, cpuLevel, memLevel, shouldHold, waitIfNeeded };
