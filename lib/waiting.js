'use strict';
/**
 * waiting.js — is a session waiting for an answer? The まとめ役 (lib/route.js) sends nothing to one that is:
 * the words would be read as the answer to what it asked. Asked of a board card, and again of a message held
 * for later just before it goes (lib/queue.js drain).
 */
const Columns = require('./board/columns.js');
const Perm = require('./perm.js');
const SessionIndex = require('./sessionIndex.js');
const LastMessage = require('./lastMessage.js');

/** @returns {'permission'|'question'|null} for a card as lib/board/state.js hands it over */
function ofCard(c) {
  if (!c) return null;
  if (c.permAsk) return c.permAsk.questions ? 'question' : 'permission';
  if (c.column === 'approval') return /^asked you a question/.test(c.reason || '') ? 'question' : 'permission';
  if (c.aliveStatus === 'waiting') return !c.aliveWaitingFor || c.aliveWaitingFor === 'permission prompt' ? 'permission' : 'question';
  // closed by you: what it asked then is not waited for
  if (c.column === 'done' || c.column === 'working') return null;
  // `blocked` is the CLI's own word for a background session that needs your answer
  if (c.aliveState === 'blocked' && c.aliveStatus !== 'busy') return 'question';
  if (c.last && c.last.inTurn && Columns.looksLikeAQuestion(c.last.assistant)) return 'question';
  return null;
}

/** The same for a held item `i`, with its alive.js entry `a` (undefined: not running). */
function ofHeld(i, a) {
  if (a && (a.status === 'waiting' || a.waitingFor)) return !a.waitingFor || a.waitingFor === 'permission prompt' ? 'permission' : 'question';
  if (a && a.state === 'blocked' && a.status !== 'busy') return 'question';
  if (Perm.list().some((x) => x.session === i.id)) return 'permission';
  const rec = SessionIndex.lookup(i.agent, i.id);
  const last = rec ? LastMessage.lastMessage({ agent: i.agent, id: i.id, file: rec.file }) : null;
  return last && last.inTurn && Columns.looksLikeAQuestion(last.assistant) ? 'question' : null;
}

module.exports = { ofCard, ofHeld };
