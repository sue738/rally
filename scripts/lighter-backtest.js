#!/usr/bin/env node
'use strict';
/**
 * lighter-backtest.js — would a "the next message is fine on a lighter model" hint have been right on the past?
 *
 *   node scripts/lighter-backtest.js        last 60 days of this machine's claude sessions (DAYS=n to change)
 *
 * Whether a lighter model would have answered as well cannot be read from a transcript. What can be read is whether
 * the turn that followed was light: a short ask answered with no file edit, no command, no subagent and at most a
 * few look-ups. So each turn is replayed as "the hint would have shown before it" when the turns before it were
 * light (and, optionally, the session had been quiet for a while), and scored by whether that turn was light too.
 * The base rate is every turn on that model.
 */
const P = require('path').join(__dirname, '..', 'lib') + '/';
const Scan = require(P + 'scan.js');
const now = Date.now(), DAYS = +process.env.DAYS || 60;
const RJ = require(P + 'rates.json'), RATES = RJ.claude, MENU = RJ.menu;   // [input, output, cache read, cache write 5m, cache write 1h] per million
const { found } = Scan.sessions({ sinceMs: now - DAYS * 864e5 });
const fam = (m) => (/fable|mythos/i.test(m) ? 'fable' : /opus/i.test(m) ? 'opus' : /sonnet/i.test(m) ? 'sonnet' : /haiku/i.test(m) ? 'haiku' : m ? 'other' : '');
const cat = (t) => (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(t) ? 'edit' : t === 'Bash' ? 'bash' : /^(Agent|Task|Workflow)$/.test(t) ? 'agent' : /^(Read|Grep|Glob|LS)$/.test(t) ? 'read' : /^Web/.test(t) ? 'web' : 'other');

// one session → its turns: {start, end, gap, ask (chars), said (chars), tools:{cat:n}, n, model}
const sessions = [];
for (const f of found) for (const s of f.sessions) {
  if (s.agent !== 'claude' || s.parentId != null || s.automated) continue;
  // the words of each ask, by its time (the scan keeps only their length)
  const said = new Map(), reqs = [];
  try {
    let lastId = null;
    for (const l of require('fs').readFileSync(s.file, 'utf8').split('\n')) {
      if (!l) continue;
      if (l.indexOf('"type":"assistant"') >= 0) {
        // one request = one message id (its lines repeat the usage): lib/lastMessage.js usageAcc counts it the same way
        let j; try { j = JSON.parse(l); } catch (e) { continue; }
        const m = j && j.message, u = m && m.usage;
        if (!u || j.isSidechain || m.model === '<synthetic>' || (m.id && m.id === lastId)) continue;
        lastId = m.id || null;
        const r = RATES[m.model] || RATES[MENU[fam(m.model)]]; if (!r) continue;
        const cw = u.cache_creation_input_tokens || 0, cw1 = (u.cache_creation && u.cache_creation.ephemeral_1h_input_tokens) || 0;
        const write = ((cw - cw1) * r[3] + cw1 * r[4]) / 1e6, read = (u.cache_read_input_tokens || 0) * r[2] / 1e6;
        reqs.push({ t: Date.parse(j.timestamp), fam: fam(m.model), usd: (u.input_tokens || 0) * r[0] / 1e6 + (u.output_tokens || 0) * r[1] / 1e6 + read + write, write, cw, ctx: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + cw });
        continue;
      }
      if (l.indexOf('"type":"user"') < 0) continue;
      let j; try { j = JSON.parse(l); } catch (e) { continue; }
      const c = j && j.message && j.message.content;
      const txt = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b && b.type === 'text').map((b) => b.text).join('\n') : '';
      if (txt) said.set(Date.parse(j.timestamp), txt.trim());
    }
  } catch (e) { /* unreadable: no words for this one */ }
  const turns = []; let cur = null, model = '';
  for (const e of s.events || []) {
    if (e.kind === 'user' && e.human) {
      if (cur) turns.push(cur);
      cur = { start: e.t, end: e.t, ask: e.chars || 0, text: said.get(e.t) || '', said: 0, tools: {}, n: 0, model, before: model };
      continue;
    }
    if (e.kind === 'assistant' && e.model) { model = fam(e.model); if (cur) cur.model = model; }
    if (!cur || e.injected) continue;
    if (e.t > cur.end) cur.end = e.t;
    if (e.kind === 'assistant' && e.chars) cur.said += e.chars;
    if (e.kind === 'tool_call') { const c = cat(e.tool || ''); cur.tools[c] = (cur.tools[c] || 0) + 1; cur.n++; }
  }
  if (cur) turns.push(cur);
  for (let i = 0; i < turns.length; i++) turns[i].gap = i ? turns[i].start - turns[i - 1].end : null;
  // each request's cost goes to the turn it was made in
  { let i = 0; for (const r of reqs.sort((a, b) => a.t - b.t)) { while (i + 1 < turns.length && turns[i + 1].start <= r.t) i++; const t = turns[i]; if (!t || r.t < t.start) continue;
      t.usd = (t.usd || 0) + r.usd; t.reqs = (t.reqs || 0) + 1; if (t.first == null) t.first = r; } }
  if (turns.length) sessions.push(turns);
}
const all = sessions.flat();
console.log(`claude sessions ${sessions.length}, turns ${all.length} (last ${DAYS} days)`);

// what "light" means, from strict to loose
const LIGHT = {
  strict: (t) => !t.tools.edit && !t.tools.bash && !t.tools.agent && t.n <= 3 && t.ask <= 300,
  loose: (t) => !t.tools.edit && !t.tools.agent && t.n <= 6 && t.ask <= 600,
};
const pct = (a, b) => (b ? (a / b * 100).toFixed(0) + '%' : '–');
for (const model of ['fable', 'opus']) {
  const on = all.filter((t) => t.model === model);
  console.log(`\n== ${model}: ${on.length} turns`);
  for (const [name, light] of Object.entries(LIGHT)) {
    console.log(`  light = ${name}: base rate ${pct(on.filter(light).length, on.length)} of its turns are light`);
    for (const K of [1, 2, 3]) for (const G of [0, 5, 60]) {
      let fired = 0, right = 0, sess = 0;
      for (const turns of sessions) {
        let any = false;
        for (let i = K; i < turns.length; i++) {
          const t = turns[i];
          if (t.before !== model) continue;                                   // the model the box would show before this send
          if (!turns.slice(i - K, i).every(light)) continue;
          if (G && !(t.gap != null && t.gap >= G * 60e3)) continue;
          fired++; any = true; if (light(t)) right++;
        }
        if (any) sess++;
      }
      console.log(`    after ${K} light turn(s)${G ? `, quiet ${G}+ min` : ''}: shown ${String(fired).padStart(4)} times in ${String(sess).padStart(3)} sessions (${(fired / (DAYS / 7)).toFixed(1)}/week) → the next turn was light ${pct(right, fired)}`);
    }
  }
}

// ---- the words being sent: does the ask itself say the turn will be light?
// a question, short, with no word that asks for work
const QUESTION = /[?？]\s*$|だっけ|かな[?？。]?$|ですか|ますか|なの[?？]|どう思|教えて|って(何|なに)|とは[?？]|なんで|なぜ|どうして|わかる[?？]|できる(の|んだっけ)?[?？]|\b(what|why|how|which|is there|can (you|i|we)|does|should)\b/i;
const WORK = /実装|修正|直し|直す|作っ|作成|作ろ|追加|変更|進め|やって|やろう|出して|リリース|コミット|適用|書いて|書き直|調べて|調査|洗い出|確認して|検証|テスト|レビュー|まとめて|整理|移行|削除|消して|入れて|反映|対応|お願い|してください|してくれ|してほしい|\b(fix|implement|add|create|update|run|write|refactor|review|investigate|deploy|release|commit|push)\b/i;
const ASKS = {
  'question ≤120, no work word': (x) => x.length > 0 && x.length <= 120 && QUESTION.test(x) && !WORK.test(x),
  'question ≤200, no work word': (x) => x.length > 0 && x.length <= 200 && QUESTION.test(x) && !WORK.test(x),
  '≤60, no work word': (x) => x.length > 0 && x.length <= 60 && !WORK.test(x),
  'question ≤120 (work word allowed)': (x) => x.length > 0 && x.length <= 120 && QUESTION.test(x),
};
const withText = all.filter((t) => t.text);
console.log(`\n== by the words being sent (${withText.length} of ${all.length} turns have their words)`);
for (const model of ['fable', 'opus']) {
  const on = withText.filter((t) => t.before === model);
  console.log(`  ${model}: ${on.length} turns`);
  for (const [name, light] of Object.entries(LIGHT)) for (const [an, ask] of Object.entries(ASKS)) {
    const hit = on.filter((t) => ask(t.text)), ok = hit.filter(light);
    // and with the turn before it light too
    let f2 = 0, r2 = 0;
    for (const turns of sessions) for (let i = 1; i < turns.length; i++) { const t = turns[i]; if (t.before !== model || !t.text || !ask(t.text) || !light(turns[i - 1])) continue; f2++; if (light(t)) r2++; }
    console.log(`    [light=${name}] ${an}: ${String(hit.length).padStart(4)} asks (${(hit.length / (DAYS / 7)).toFixed(1)}/week) → light ${pct(ok.length, hit.length)}   | and the turn before was light: ${String(f2).padStart(4)} → ${pct(r2, f2)}`);
  }
}
if (process.env.SHOW) {
  const ask = ASKS['question ≤120, no work word'], light = LIGHT.loose;
  const miss = withText.filter((t) => t.before === 'opus' && ask(t.text) && !light(t));
  console.log(`\n-- misses (opus, question ≤120, not light): ${miss.length}; a sample`);
  for (const t of miss.slice(0, +process.env.SHOW)) console.log('   ', JSON.stringify(t.text.slice(0, 90)), JSON.stringify(t.tools), 'tools', t.n);
}

// ---- where the money is: light turns, and coming back to a session whose cache has gone cold
const usd = (a) => a.reduce((s, t) => s + (t.usd || 0), 0), $ = (n) => '$' + n.toFixed(0);
console.log('\n== cost (API prices), by what the turn was');
for (const model of ['fable', 'opus', 'sonnet']) {
  const on = all.filter((t) => t.model === model && t.usd), tot = usd(on); if (!on.length) continue;
  console.log(`  ${model}: ${$(tot)} over ${on.length} turns`);
  for (const [name, light] of Object.entries(LIGHT)) { const l = on.filter(light); console.log(`    light (${name}): ${pct(l.length, on.length)} of the turns, ${pct(usd(l), tot)} of the cost (${$(usd(l))}); a light turn costs $${(usd(l) / (l.length || 1)).toFixed(2)} on average, another $${((tot - usd(l)) / ((on.length - l.length) || 1)).toFixed(2)}`); }
  // back after the cache went cold: the first request writes the whole context again
  for (const G of [5, 60]) {
    const cold = on.filter((t) => t.gap != null && t.gap >= G * 60e3 && t.first && t.first.cw >= 0.5 * t.first.ctx);
    const w = cold.reduce((s, t) => s + t.first.write, 0);
    const big = cold.filter((t) => t.first.ctx >= 200000), wb = big.reduce((s, t) => s + t.first.write, 0);
    console.log(`    back after ${G}+ min with the cache gone: ${cold.length} turns, their first request's cache write ${$(w)} = ${pct(w, tot)} of the cost` +
      ` (at 200k+: ${big.length} turns, ${$(wb)}); of those turns, light ${pct(cold.filter(LIGHT.loose).length, cold.length)} (loose) / ${pct(cold.filter(LIGHT.strict).length, cold.length)} (strict)`);
  }
}

// ---- is "quiet for an hour" the same as "the cache is gone"? (the first request after the gap writes most of the context again)
console.log('\n== after a gap, was the cache gone? (first request of the turn wrote half or more of its context)');
for (const model of ['fable', 'opus', 'sonnet']) {
  const on = all.filter((t) => t.model === model && t.first && t.gap != null && t.first.ctx >= 50000);
  const band = (lo, hi) => { const x = on.filter((t) => t.gap >= lo * 60e3 && t.gap < hi * 60e3); return `${lo}–${hi === Infinity ? '' : hi} min: ${pct(x.filter((t) => t.first.cw >= 0.5 * t.first.ctx).length, x.length)} of ${x.length}`; };
  console.log(`  ${model}: ${band(0, 5)} | ${band(5, 55)} | ${band(55, 65)} | ${band(65, Infinity)}`);
}
