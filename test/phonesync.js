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
    // Working is for the model (or a subagent) at work: a command left running after the answer only shows on the card
    const Bg = require('../lib/bgtasks.js');
    const wrap = (cmd) => `/bin/bash -c source /x/shell-snapshots/snapshot-bash-1.sh && eval '${cmd}' < /dev/null`;
    const left = ['bash scripts/verify.sh', './bin-sb-base', 'java -jar cloud-firestore-emulator.jar'].map((cmd) => {
      const c = { id: 'w', agent: 'claude', alive: true, alivePid: 10, turnEnded: true, column: 'answered' };
      Bg.apply([c], { fanShells: () => null, io: { ps: [{ pid: 11, ppid: 10, pgid: 11, etimeS: 60, command: wrap(cmd) }], outputs: () => new Map([[11, '/t/tasks/b1.output']]), mtime: () => Date.now() } });
      return c;
    });
    ok('★ lanes: an answered session whose command still runs (a test run, a server, an emulator) stays Your Turn and says what runs',
      left.every((c) => c.column === 'answered' && c.background && c.background.n === 1));
  } finally {
    if (was === undefined) delete process.env.RALLY_DONE; else process.env.RALLY_DONE = was;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
};
