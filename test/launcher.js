/**
 * launcher.js — the launcher's two pages (lib/launcher/), run against a stand-in DOM. Run: node test/launcher.js
 * Exit 0: passed. The real window, its keys and its look are app/selftest/route.js's.
 */
'use strict';
const vm = require('vm');
const Page = require('../lib/page.js');

let bad = 0, good = 0;
const ok = (n, c) => { console.log(c ? '  ✓' : '  ✗', n); if (c) good++; else bad++; };

function run(which, store = {}) {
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
  const js = Page.launcher(which).split('<script>')[1].split('</script>')[0];
  vm.createContext(context);
  const names = which === 'box' ? 'bxMatch,bxPrep,bxWords,bxKey,bxItems,bxTyped,bxMove,bxSubmit,bxKeydown,bxRestore,bxShow,sel:()=>bxSel,shown:()=>bxShown.map(i=>i.id),t'
    : 'tsSubmit,tsAnswer,tsCancel,tsCount,tsLineHtml,tsItems,tsTheme,t';
  const api = vm.runInContext(`${js}\n;({${names}})`, context);
  return { api, posted, el, store, classes, now: () => now, advance: (ms) => { now += ms; }, timers };
}

const NOW = Date.UTC(2026, 0, 15, 12);
const items = [
  { id: 'login', title: 'ログイン画面の不具合', dir: '/w/shop-web', t: NOW - 3 * 3600000, said: 'ログインできないので直して' },
  { id: 'invoice', title: '請求書の出力', dir: '/w/shop-api', t: NOW - 60000, said: 'PDF で出せるようにして\n登録番号も' },
  { id: 'tea', title: '紅茶の記事', dir: '/w/blog', t: NOW - 3 * 86400000, said: 'ダージリンの淹れ方' },
  { id: 'x<', title: '<img src=x>', dir: '/w/blog', t: NOW, said: '無関係' },
];
const key = (k, more = {}) => ({ key: k, keyCode: 0, preventDefault() { this.done = true; }, ...more });

// ---- the box
{
  const p = run('box');
  const { api } = p;
  ok('launcher: the page asks for its words and candidates once, and shows 「何をする？」', p.posted.filter((x) => x.type === 'ready').length === 1 && /placeholder="何をする？"/.test(Page.launcher('box')));
  const m = (q) => api.bxMatch(api.bxPrep(items), q).map((i) => i.id);
  ok('★ launcher: a request finds the sessions it is about, by title, folder and what was said', m('ログイン画面を直して')[0] === 'login' && m('請求書に登録番号')[0] === 'invoice' && m('ダージリン')[0] === 'tea' && m('shop-api')[0] === 'invoice' && m('ログ')[0] === 'login' && !m('まったく別の話題xyz').length);
  api.bxItems(items);
  const q = p.el('q');
  const type = (v) => { q.value = v; q.selectionEnd = v.length; api.bxTyped(); };
  type('ログイン画面を直して');
  ok('★ launcher: candidates appear as you type, and none is picked', api.shown()[0] === 'login' && api.sel() === '' && /aria-selected="false"/.test(p.el('hits').innerHTML) && !/aria-selected="true"/.test(p.el('hits').innerHTML) && /shop-web · 3時間前/.test(p.el('hits').innerHTML));
  ok('★ launcher: Enter with nothing picked asks the router: no session goes with it', (() => { const e = key('Enter'); api.bxKeydown(e); const s = p.posted.filter((x) => x.type === 'submit').pop(); return e.done && s.text === 'ログイン画面を直して' && s.to === null && q.value === ''; })());
  type('ログイン画面を直して');
  const enter = (more) => { const before = p.posted.length; api.bxKeydown(key('Enter', more)); return p.posted.slice(before).filter((x) => x.type === 'submit').length; };
  ok('★ launcher: the Enter that commits an IME conversion does not send (isComposing, keyCode 229, between compositionstart and end)', (() => {
    let n = enter({ isComposing: true }) + enter({ keyCode: 229 });
    q.listeners.compositionstart(); n += enter(); q.listeners.compositionend();
    return n === 0 && q.value !== '' && api.bxKey(key('Escape', { isComposing: true }), {}) === null && api.bxKey(key('ArrowDown', { keyCode: 229 }), {}) === null;
  })());
  ok('launcher: ⇧Enter is a new line, Esc closes, an empty box sends nothing', api.bxKey(key('Enter', { shiftKey: true }), {}) === null && api.bxKey(key('Escape'), {}) === 'close' && (() => { type('  '); return enter() === 0; })());
  type('ログイン画面を直して');
  api.bxKeydown(key('ArrowDown'));
  ok('★ launcher: ↓ picks the first, ↑ from it lets go again', api.sel() === 'login' && /aria-selected="true"/.test(p.el('hits').innerHTML) && (api.bxKeydown(key('ArrowUp')), api.sel() === ''));
  api.bxKeydown(key('ArrowDown'));
  const shown = api.shown().join();
  api.bxItems([{ id: 'new', title: 'ログイン画面の新しい話', dir: '/w', t: NOW + 1, said: 'ログイン画面' }, ...items]);
  ok('★ launcher: a list that arrives while a row is picked does not move it under your Enter', api.shown().join() === shown && api.sel() === 'login');
  type('ログイン画面を直してほしい');
  ok('★ launcher: typing more drops the pick', api.sel() === '' && api.shown()[0] === 'new');
  api.bxKeydown(key('ArrowDown')); api.bxKeydown(key('ArrowDown'));
  api.bxKeydown(key('Enter'));
  const sent = p.posted.filter((x) => x.type === 'submit').pop();
  ok('★ launcher: Enter on a picked row sends the words to that session', sent.to && sent.to.session === 'login' && sent.to.title === 'ログイン画面の不具合' && sent.text === 'ログイン画面を直してほしい' && api.sel() === '');
  ok('launcher: only a click picks by pointer (no hover handler), and it only picks', !('mouseover' in p.el('hits').listeners) && !('mousemove' in p.el('hits').listeners) && (() => {
    type('紅茶'); const before = p.posted.filter((x) => x.type === 'submit').length;
    p.el('hits').listeners.mousedown({ preventDefault() {}, target: { closest: () => ({ dataset: { id: 'tea' } }) } });
    return api.sel() === 'tea' && p.posted.filter((x) => x.type === 'submit').length === before;
  })());
  type('img src');
  ok('launcher: a title is text, not markup', /&lt;img src=x&gt;/.test(p.el('hits').innerHTML) && !/<img/.test(p.el('hits').innerHTML));
  type('書きかけ'); api.bxRestore('戻ってきた依頼');
  ok('★ launcher: words come back above what was typed since, and the box keeps them across a reload', q.value === '戻ってきた依頼\n書きかけ' && run('box', p.store).el('q').value === q.value);
  api.bxShow(true);
  ok('launcher: it takes the board\'s light or dark', p.classes.has('light') && (api.bxShow(false), !p.classes.has('light')));
}

// ---- the lines at the corner
{
  const p = run('toast');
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
  const held = run('toast', { launcherheld: '送る前に終了した依頼' });
  ok('toast: a request the app quit under goes back to the box', held.posted.some((x) => x.type === 'draft' && x.text === '送る前に終了した依頼'));
}

console.log(bad ? `launcher: ${good} ok, ${bad} failed` : `launcher: all passed (${good})`);
process.exit(bad ? 1 : 0);
