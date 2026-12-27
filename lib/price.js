'use strict';
/**
 * What a session's tokens would cost at API prices (USD per million tokens).
 * The list is lib/rates.json:
 *   claude  model → [in, out, cache read, cache write for 5 minutes, cache write for an hour]
 *   menu    which model each name in claude's model menu stood for when the list was written
 *   codex   model → [in, out] (OpenAI's standard tier, developers.openai.com/api/docs/pricing)
 * Only models whose rates match Claude Code's own `costUSD` records are listed. A Claude model
 * the list does not have yet is priced from those records (learn, below), and only when they
 * solve exactly; otherwise it shows as unpriced rather than guessed. On a subscription this is
 * a measure of size, not an invoice.
 *
 * Prices change more often than the app is released. The app fetches this same file from the
 * repository with its daily update check (Update.swift) and leaves it at ~/.rally/rates.json;
 * whichever of the two is dated later (`asof`) is the one in use, so a price change is one
 * commit to that file and no release.
 */
const fs = require('fs');
const Paths = require('./paths.js');
const Fsx = require('./fsx.js');

const NAME = /^[a-z0-9][a-z0-9.-]{0,60}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_BYTES = 65536;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

/** model → a row of n prices, or null. The copy has no prototype: a model named `constructor` finds nothing. */
function table(o, n) {
  if (!plain(o) || Object.keys(o).length > 200) return null;
  const out = Object.create(null);
  for (const [k, r] of Object.entries(o)) {
    if (!NAME.test(k) || !Array.isArray(r) || r.length !== n || !r.every((v) => typeof v === 'number' && isFinite(v) && v >= 0 && v <= 10000)) return null;
    out[k] = r.slice();
  }
  return out;
}

/** A price list as this file means it, or null. What was fetched is used only when every part of it is a plain number under a plain name. */
function valid(j) {
  if (!plain(j) || typeof j.asof !== 'string' || !DAY.test(j.asof)) return null;
  const claude = table(j.claude, 5), codex = j.codex === undefined ? Object.create(null) : table(j.codex, 2);
  if (!claude || !codex || !Object.keys(claude).length) return null;
  const menu = Object.create(null);
  if (j.menu !== undefined) {
    if (!plain(j.menu)) return null;
    for (const [k, v] of Object.entries(j.menu)) {
      if (!NAME.test(k) || typeof v !== 'string' || !claude[v]) return null;
      menu[k] = v;
    }
  }
  return { asof: j.asof, claude, codex, menu };
}

const BUILT = valid(require('./rates.json'));
if (!BUILT) throw new Error('lib/rates.json is not a price list');

let seen = null;   // { key: the fetched file as it was read, list }
/** The list in use: the fetched one when it is well-formed and dated later than this build's. Read again when the file changes. */
function current() {
  const f = Paths.akHome('rates.json');
  let st = null;
  try { st = fs.statSync(f); } catch (e) { st = null; }
  const key = f + ':' + (st ? st.mtimeMs + ':' + st.size : '');
  if (seen && seen.key === key) return seen.list;
  let list = BUILT;
  if (st && st.isFile() && st.size <= MAX_BYTES) {
    try { const j = valid(JSON.parse(fs.readFileSync(f, 'utf8'))); if (j && j.asof > BUILT.asof) list = j; } catch (e) { /* not a list: this build's */ }
  }
  seen = { key, list };
  return list;
}

/** claude-haiku-4-5-20251001 → claude-haiku-4-5; claude-opus-5-5[1m] → claude-opus-5-5 */
const idOf = (model) => String(model || '').replace(/\[[^\]]*\]$/, '').replace(/@.*$/, '').replace(/-\d{8}$/, '');

// ---- rates learned from Claude Code's own records, for a model the list does not have ----
// A transcript's `cost-state` entry has, per model, the tokens of each kind and what they cost. Every listed model charges
// output at 5× input, a cache write at 1.25× (5 minutes) or 2× (an hour), and a cache read at one of these shares of it,
// so one record fixes the input price: it is taken only when exactly one share gives a whole number of cents.
const READ_SHARES = [0.1, 0.05, 0.025];
const count = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0);
/** One model's record → [in, out, cache read, cache write 5m, cache write 1h], or null when it does not say. */
function solve(u) {
  if (!plain(u) || u.webSearchRequests) return null;     // a search is charged on top of the tokens
  const i = count(u.inputTokens), o = count(u.outputTokens), cr = count(u.cacheReadInputTokens), usd = count(u.costUSD);
  const w5 = count(u.cacheCreationEphemeral5mInputTokens), w1 = count(u.cacheCreationEphemeral1hInputTokens);
  // nothing read from the cache: its price cannot be told. Written but not split by kind: neither can the writes'
  if (!usd || !cr || w5 + w1 !== count(u.cacheCreationInputTokens)) return null;
  const found = [];
  for (const k of READ_SHARES) {
    const input = usd * 1e6 / (i + 5 * o + 1.25 * w5 + 2 * w1 + k * cr), cents = Math.round(input * 100);
    if (cents > 0 && Math.abs(input * 100 - cents) < 1e-5) found.push([cents / 100, k]);
  }
  if (found.length !== 1) return null;
  const [p, k] = found[0], n = (v) => Math.round(v * 1e6) / 1e6;
  return p * 5 <= 10000 ? [p, n(p * 5), n(p * k), n(p * 1.25), n(p * 2)] : null;
}

const learnedPath = () => Paths.akHome('learned-rates.json');
let kept = null;   // { key: the file as it was read, rows }
function learned() {
  const f = learnedPath();
  let st = null;
  try { st = fs.statSync(f); } catch (e) { st = null; }
  const key = f + ':' + (st ? st.mtimeMs + ':' + st.size : '');
  if (kept && kept.key === key) return kept.rows;
  let rows = null;
  if (st && st.isFile() && st.size <= MAX_BYTES) {
    try { rows = table(JSON.parse(fs.readFileSync(f, 'utf8')), 5); } catch (e) { rows = null; }
  }
  kept = { key, rows: rows || Object.create(null) };
  return kept.rows;
}
/** A record as a transcript has it: kept when its model is unlisted and it solves. The newest one read wins. */
function learn(model, u) {
  const id = idOf(model);
  if (!id.startsWith('claude-') || !NAME.test(id) || current().claude[id]) return;
  const row = solve(u);
  if (!row || String(learned()[id]) === String(row)) return;
  try { Fsx.writeJSONAtomic(learnedPath(), { ...learned(), [id]: row }); kept = null; } catch (e) { /* learned again from the next record */ }
}

function rateOf(model) {
  const m = idOf(model);
  return current().claude[m] || learned()[m] || null;
}
/** by: { model: { i, o, cr, cw5, cw1 } } → { usd, unpriced: [model…] } */
function cost(by) {
  let usd = 0; const unpriced = [];
  for (const [model, t] of Object.entries(by || {})) {
    const r = rateOf(model);
    if (!r) { if ((t.i || 0) + (t.o || 0) + (t.cr || 0) + (t.cw5 || 0) + (t.cw1 || 0) > 0) unpriced.push(model); continue; }
    usd += ((t.i || 0) * r[0] + (t.o || 0) * r[1] + (t.cr || 0) * r[2] + (t.cw5 || 0) * r[3] + (t.cw1 || 0) * r[4]) / 1e6;
  }
  return { usd, unpriced };
}

/**
 * What the page shows beside a model: { asof, claude: { opus: [in, out], … }, codex: { model: [in, out] } }.
 * claude's are by the names its menu uses. `names` is what each stands for today ({ fable: 'claude-fable-5-2' },
 * lib/aliases.js); a name the CLI has not answered for takes the list's own `menu`. A name whose model is
 * not listed has no price rather than its predecessor's. `built`: this build's list, whatever was fetched.
 */
function shown(names, built) {
  const l = built ? BUILT : current(), claude = {};
  for (const k of new Set([...Object.keys(l.menu), ...Object.keys(names || {})])) {
    if (!NAME.test(k)) continue;
    const id = names && own(names, k) && typeof names[k] === 'string' ? names[k] : l.menu[k];
    const r = id && (l.claude[idOf(id)] || learned()[idOf(id)]);
    if (r) claude[k] = r.slice(0, 2);
  }
  return { asof: l.asof, claude, codex: { ...l.codex } };
}

module.exports = { get RATES() { return current().claude; }, rateOf, cost, shown, valid, current, solve, learn };
