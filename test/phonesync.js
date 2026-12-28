'use strict';
/** phonesync.js — archive on another device ⇄ 完了, and Remote Control's side file. */
const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports = (ok) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'phonesync-'));
  const was = process.env.RALLY_DONE;
  process.env.RALLY_DONE = path.join(tmp, 'done.json');
  try {
    const Claude = require('../lib/vendor/readers/claude.js');
    const Done = require('../lib/done.js');
    const Send = require('../lib/board/send.js');
    const dir = path.join(tmp, 'p', 's1');
    fs.mkdirSync(path.join(dir, 'remote-control'), { recursive: true });
    const line = (o) => JSON.stringify({ timestamp: '2026-01-01T00:00:00Z', sessionId: 's1', ...o }) + '\n';
    const main = path.join(tmp, 'p', 's1.jsonl');
    fs.writeFileSync(main, line({ type: 'user', message: { content: 'hi' } })
      + line({ type: 'system', subtype: 'informational', content: 'Remote Control disconnected — this session was ended or archived from another device or app (code 4090)' }));
    const side = path.join(dir, 'remote-control', 's1.jsonl');
    fs.writeFileSync(side, line({ type: 'attachment', entrypoint: 'sdk-cli' }));
    ok('phone: an archive from another device is read from the transcript', Claude.parseFile(main, tmp).events.some((e) => e.sub === 'remote-end'));
    ok('phone: Remote Control\'s side file is not a second session', Claude.parseFile(side, tmp) === null);

    const card = () => ({ agent: 'claude', id: 's1', column: 'answered', turnStart: 1000, remoteEndedAt: 5000 });
    let c = card(); Done.adoptRemote([c]); Done.apply([c]);
    ok('phone: an archived session is 完了', c.column === 'done' && c.done.via === 'remote');
    Done.clear({ agent: 'claude', id: 's1' });
    c = card(); Done.adoptRemote([c]); Done.apply([c]);
    ok('phone: taken back, the same archive does not close it again', c.column === 'answered');
    c = { ...card(), id: 's2', turnStart: 5000 + 120000 }; Done.adoptRemote([c]); Done.apply([c]);
    ok('phone: one you went on in after the archive stays open', c.column === 'answered');

    const Sessions = require('../lib/board/sessions.js');
    const nm = path.join(tmp, 'newmodel');
    fs.writeFileSync(nm, 'sonnet\n');
    const set = Sessions.newModel(nm);
    fs.writeFileSync(nm, 'rm -rf');
    ok('new session: ~/.rally/newmodel picks the starting model, anything else is ignored', set === 'sonnet' && Sessions.newModel(nm) === '' && Sessions.newModel(nm + '.none') === '');
    const stopped = [];
    const run = (over) => Send.stopRemote('x', { live: new Map([['x', { rc: true, kind: 'background', status: 'idle', shorts: ['abc'], ...over }]]), stop: (s) => stopped.push(s) });
    ok('phone: 完了 stops an idle background session on Remote Control', run({}) && stopped.join() === 'abc');
    ok('phone: …not a terminal\'s, a busy one, one with tasks running, or one not on Remote Control',
      !run({ kind: 'interactive' }) && !run({ status: 'busy' }) && !run({ bg: { n: 1 } }) && !run({ rc: false }) && stopped.length === 1);
    const jobs = path.join(tmp, 'jobs'), wasJobs = process.env.RALLY_CLAUDE_JOBS;
    fs.mkdirSync(path.join(jobs, 'abcdef12'), { recursive: true });
    fs.writeFileSync(path.join(jobs, 'abcdef12', 'state.json'), JSON.stringify({ inFlight: { tasks: 1, kinds: ['session_cron'] } }));
    process.env.RALLY_CLAUDE_JOBS = jobs;
    const held = run({ shorts: ['abcdef12'] });
    if (wasJobs === undefined) delete process.env.RALLY_CLAUDE_JOBS; else process.env.RALLY_CLAUDE_JOBS = wasJobs;
    ok('phone: …nor one holding a timed wake-up', !held && stopped.length === 1);
    const Bg = require('../lib/bgtasks.js');
    const bcard = (over) => ({ column: 'answered', turnEnded: true, background: { n: 1 }, bgTasks: [{ full: 'bash scripts/verify.sh', stale: false }], ...over });
    const lane = (over) => { const c = bcard(over); Bg.awaiting([c]); return c.column; };
    ok('lanes: an answered session whose test run still goes is Working', lane({}) === 'working');
    ok('lanes: …not for a server or a watcher, a stale loop, a question to you, or a set-aside card',
      lane({ bgTasks: [{ full: 'npm run dev' }] }) === 'answered' && lane({ bgTasks: [{ full: 'python3 -m http.server 8000' }] }) === 'answered'
      && lane({ bgTasks: [{ full: 'tail -f log.txt' }] }) === 'answered' && lane({ bgTasks: [{ full: 'until x; do sleep 9; done', stale: true }] }) === 'answered'
      && lane({ column: 'needs-you' }) === 'needs-you' && lane({ column: 'stale' }) === 'stale');
  } finally {
    if (was === undefined) delete process.env.RALLY_DONE; else process.env.RALLY_DONE = was;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};
