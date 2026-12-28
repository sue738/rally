/**
 * launcher.js — the lines at the corner (lib/launcher/), run against a stand-in DOM. Run: node test/launcher.js
 * Exit 0: passed. The real window, its keys and its look are app/selftest/route.js's.
 */
'use strict';
const vm = require('vm');
const Page = require('../lib/page.js');

let bad = 0, good = 0;
const ok = (n, c) => { console.log(c ? '  ✓' : '  ✗', n); if (c) good++; else bad++; };

function run(store = {}) {
  const posted = [], els = {}, timers = [];
  let now = Date.UTC(2026, 0, 15, 12);
  const el = (id) => els[id] || (els[id] = {
    id, value: '', innerHTML: '', hidden: false, offsetHeight: 60, selectionEnd: 0, scrollHeight: 62, style: {}, listeners: {},
    addEventListener(n, f) { this.listeners[n] = f; }, focus() {}, setSelectionRange(a) { this.selectionEnd = a; }, querySelector: () => null, querySelectorAll: () => [],
  });
  const classes = new Set();
  const context = {
    console, Math, JSON, String, Array, Object, Set, Map, RegExp, Number,
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } },
    document: { body: { classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, childNodes: [], querySelectorAll: () => [] }, documentElement: {}, getElementById: el },
    window: { webkit: { messageHandlers: { launcher: { postMessage: (m) => posted.push(JSON.parse(JSON.stringify(m))) } } } },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    setTimeout: (f, ms) => { timers.push({ f, ms }); return timers.length; }, clearTimeout: (n) => { if (timers[n - 1]) timers[n - 1].f = () => {}; },
  };
  const js = Page.launcher().split('<script>')[1].split('</script>')[0];
  vm.createContext(context);
  const names = 'tsSubmit,tsAnswer,tsCancel,tsCount,tsLineHtml,tsItems,tsTheme,t';
  const api = vm.runInContext(`${js}\n;({${names}})`, context);
  return { api, posted, el, store, classes, now: () => now, advance: (ms) => { now += ms; }, timers };
}

// ---- the lines at the corner
{
  const p = run();
  const { api } = p;
  const routes = () => p.posted.filter((x) => x.type === 'route');
  const html = () => p.el('lines').innerHTML;
  const last = () => routes().filter((x) => x.op === 'decide' || x.op === 'pick').pop().token;
  api.tsSubmit({ text: 'ログインを直して', to: null });
  ok('★ toast: a request with no session asks the router, and can be cancelled at once', routes().length === 1 && routes()[0].op === 'decide' && /送り先を決めています/.test(html()) && /取り消す/.test(html()) && p.store.launcherheld === 'ログインを直して');
  api.tsAnswer({ op: 'decide', token: last(), ok: true, key: 'k1', kind: 'new', dir: '/w/shop-web', model: 'sonnet' });
  ok('★ toast: then 「行き先 / モデル」 and 取り消す counting down; nothing is sent yet', /新規 · shop-web \/ Sonnet/.test(html()) && /取り消す\(残り5秒\)/.test(html()) && !routes().some((x) => x.op === 'go'));
  api.tsCancel([...api.tsItems.values()][0]);
  ok('★ toast: 取り消す sends nothing and brings the box back with the words', routes().some((x) => x.op === 'cancel' && x.key === 'k1') && !routes().some((x) => x.op === 'go') && p.posted.some((x) => x.type === 'back' && x.text === 'ログインを直して') && !/class="ln/.test(html()));
  api.tsSubmit({ text: '登録番号を足して', to: { session: 'invoice', title: '請求書の出力' } });
  ok('★ toast: a picked session is not put to the model', routes().pop().op === 'pick' && routes().pop().to === 'invoice');
  api.tsAnswer({ op: 'pick', token: last(), ok: true, key: 'k2', kind: 'resume', session: 'invoice', title: '請求書の出力', model: 'claude-opus-5-6-20261101' });
  p.advance(5001); api.tsCount();
  ok('★ toast: when the time is up it is sent, once, and can no longer be taken back', routes().filter((x) => x.op === 'go' && x.key === 'k2').length === 1 && !/class="undo"/.test(html()) && !p.store.launcherheld);
  api.tsAnswer({ op: 'go', token: last(), ok: true, result: 'sent', kind: 'resume', session: 'invoice' });
  ok('toast: then it says what was done, and the board is told to look', /「請求書の出力」を再開して送りました/.test(html()) && /Opus 5\.6</.test(html()) && p.posted.some((x) => x.type === 'sent'));
  api.tsSubmit({ text: 'いいよ', to: null });
  api.tsAnswer({ op: 'decide', token: last(), ok: false, kind: 'approval' });
  ok('★ toast: not sent, it says why and keeps the words for the box', /聞いてきたセッションの返事欄/.test(html()) && /ln bad/.test(html()) && p.posted.some((x) => x.type === 'draft' && x.text === 'いいよ') && !p.posted.some((x) => x.type === 'back' && x.text === 'いいよ'));
  api.tsSubmit({ text: '続き', to: { session: 'w', title: '<b>待ち</b>' } });
  api.tsAnswer({ op: 'pick', token: last(), ok: false, kind: 'waiting', waiting: 'question' });
  ok('★ toast: a picked session that waits for an answer gets nothing, and its title is text', /質問の返事待ちなので送っていません/.test(html()) && !/<b>待ち/.test(html()));
  api.tsSubmit({ text: '決めている間に取り消す', to: null });
  const tok = last();
  api.tsCancel(api.tsItems.get(tok));
  api.tsAnswer({ op: 'decide', token: tok, ok: true, key: 'k3', kind: 'new', dir: '/w', model: 'haiku' });
  ok('toast: cancelled while it was being chosen, the choice is taken back as it arrives', routes().some((x) => x.op === 'cancel' && x.key === 'k3') && !routes().some((x) => x.op === 'go' && x.key === 'k3'));
  const held = run({ launcherheld: '送る前に終了した依頼' });
  ok('toast: a request the app quit under goes back to the box', held.posted.some((x) => x.type === 'draft' && x.text === '送る前に終了した依頼'));
}

console.log(bad ? `launcher: ${good} ok, ${bad} failed` : `launcher: all passed (${good})`);
process.exit(bad ? 1 : 0);
