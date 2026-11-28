'use strict';
/**
 * start.js — start a new session, and say what came of it.
 *
 * The one start behind `rally run`, the board server's /api/run and a start held for a time
 * (lib/starts.js): what was attached is put where the session can read it (lib/attach.js
 * forStart), the CLI is started (lib/dispatch.js dispatch), and its first words are waited
 * for (outcome). A start the CLI did not take is an error in the CLI's own words — three
 * callers each reading that their own way is how one of them came to drop the options.
 */
const { t: tr } = require('./i18n.js');
const Dispatch = require('./dispatch.js');
const Attach = require('./attach.js');

/** How long the CLI's first words are waited for: codex 聞く starts an app server first and says when the turn is under way. */
function waitMs(agent, r) { return r.ask ? 20000 : agent === 'codex' ? 1200 : 6000; }

/** A start the CLI did not take, for a person: its own words, with what about the CLI may explain them (Dispatch.reason). */
function refusal(agent, got) {
  return got.exit
    ? tr('{agent} がエラーで終了しました(終了コード {code}): {why}', { agent, code: got.exit.signal ? `signal ${got.exit.signal}` : got.exit.code, why: Dispatch.reason(agent, got) })
    : tr('{agent} が起動しませんでした: {why}', { agent, why: Dispatch.reason(agent, got) });
}

/**
 * Start `agent` on `text` in `dir`.
 * @returns the dispatch's {pid, log, argv, cwd, ask?, bg?}, with `error` when the CLI did not take the
 *   start and `conversation` when it said which one it is (codex 聞く); or {error, early: true} when
 *   nothing was started (what was attached could not be put where the session reads it).
 * Throws what Dispatch.dispatch throws: an agent that is not one, an empty text, a folder that is not there.
 * `fork`: the session to cut a copy from (claude --fork-session) instead of a new one.
 */
function begin({ agent, text, dir, model, effort, chrome, mode, worktree, attachments, fork }) {
  const at = Attach.forStart({ agent, cwd: dir, files: attachments, worktree: !!worktree && !fork });
  if (at.error) return { error: at.error, early: true };
  const r = Dispatch.dispatch({ agent, text: String(text || '') + at.lines, model, effort, chrome: !!chrome, mode: mode || undefined, worktree: !!worktree, dir, addDirs: at.addDirs,
    ...(fork ? { session: Dispatch.recordId('claude', fork), fork: true, model: undefined } : {}) });
  const got = Dispatch.outcome(r.log, waitMs(agent, r), r.pid, { bg: !!r.bg });
  if (got && got.refused) r.error = refusal(agent, got);
  if (got && got.conversation) r.conversation = got.conversation;
  return r;
}

module.exports = { begin, refusal, waitMs };
