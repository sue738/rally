# Rally

**Every coding-agent session on your Mac in one list: whose turn it is, what each one last said, and a place to answer it.**

Rally reads the transcripts that Claude Code, Codex, Antigravity, Gemini CLI and Cursor
already write on your machine and sorts every session into four lanes: **Your Turn**,
**Waiting**, **Working** and **Completed**. From the same window you answer permission
prompts, send the next message, start new sessions, and open a session's real terminal.
It is a macOS app and a Node CLI; nothing leaves the Mac.

<picture>
  <source srcset="docs/board-light.png" media="(prefers-color-scheme: light)">
  <img src="docs/board-dark.png" alt="Rally: sessions grouped by lane on the left, the selected session's terminal on the right">
</picture>

*The screenshot shows made-up fixture sessions.*

## Install

**The app** (macOS 14 or later). Download `Rally-<version>-arm64.dmg` (Apple silicon) or
`-x86_64.dmg` (Intel) from the [releases](https://github.com/sue738/rally/releases)
and drag **Rally** to Applications. Node is bundled; nothing else needs installing.

The app is ad-hoc signed but not notarized, so macOS blocks the first open of a download:
open it once, then **System Settings → Privacy & Security → Open Anyway**. Or clear the
quarantine yourself: `xattr -dr com.apple.quarantine /Applications/Rally.app`.

**Homebrew** (a personal tap; the cask clears the quarantine for you):

```bash
brew install --cask sue738/tap/rally
```

**The CLI only** (Node ≥ 22.13; serves the same page in your browser):

```bash
npx github:sue738/rally          # opens http://127.0.0.1:7331/
npx github:sue738/rally now      # the lanes as text
# or
git clone https://github.com/sue738/rally && cd rally && node bin/rally.js
```

`node bin/rally.js --help` lists the other commands (`run`, `reply`, `ask`, `queue`, `perm`, `done`, …).

## First run

Open Rally. It reads sessions touched in the last 24 hours, and the last 7 days while
**Completed** is shown (**+** / **−** widen or narrow that), plus any card still in Your Turn or Waiting however old, and refreshes on its own. **⌥⌘K** shows or hides the window from
anywhere; closing the window parks it instead of quitting. *Start at Login* is in the app
menu. The UI is in English or Japanese: it follows the system language, and ⚙ → **English / 日本語** switches it.

To answer Claude Code permission prompts from Rally, add its hook to
`~/.claude/settings.json` yourself (Rally adds no hooks there; the one change it makes to that file is
`permissions.defaultMode: "auto"`, when you choose auto mode for every session from the board). The app keeps
`~/.rally/bin/permhook` pointing at its own copy:

```json
"hooks": { "PermissionRequest": [{ "matcher": "*", "hooks": [{ "type": "command",
  "command": "/Users/<you>/.rally/bin/permhook", "timeout": 86400 }] }] }
```

When Rally is not open, the hook prints nothing and the prompt stays in the terminal as usual.

To show Claude's 5-hour and weekly allowance in the header, let Rally see what Claude Code
hands its status line. Set `statusLine` in the same file; an existing status line goes after
it and keeps printing as before (the header's **Show Claude allowance** button shows the exact line):

```json
"statusLine": { "type": "command", "command": "~/.rally/bin/statusline ~/your/statusline" }
```

Codex's allowance needs nothing: it is in Codex's own session logs.

When a personal Claude Code or Codex session stops with an explicit five-hour
usage-limit error, Rally schedules one continuation in that same session after
the recorded reset time. Rally must be running to deliver it (closing its window
is fine). A background session that still has a shell or a subagent running is
continued too: the message is handed to it as it runs, in Rally's own words. A
session open in a terminal is left to you. A manual or native continuation
cancels the scheduled message. `~/.rally/app.log` says what was decided about
each stop (`"ev":"rate-resume"`). Codex
also needs a recent allowance record showing that its five-hour window, rather
than its weekly window, ran out. If the reset time or window cannot be confirmed,
Rally leaves the session for you to resume yourself.

## The lanes

| lane | what is in it |
|---|---|
| **Your Turn** | waiting on you: a permission prompt or a question, a session that finished its turn, or one where you spoke last and nothing followed; in time order (the header flips oldest or newest first) |
| **Waiting** | sessions you set aside (drag a card here). Cards do not move here on their own unless ⚙ → **Automatic lane moves** → **Move after a set time** is on (then: quiet for 1–3 days by default) |
| **Working** | wrote within the last minute, has a subagent still running, or `claude agents` says it is busy |
| **Completed** | sessions you marked done, one-shot and machine-started runs, and (only with timed moves on) anything quiet for over 3 days. Hidden until you turn on **Completed** in the header |

The lane comes from each session's last transcript entries and its subagents', corrected
by the live process state from `claude agents --json`. A card entering Your Turn raises a
macOS notification and bumps the Dock badge.

The header's **Card fields** chooses what a card shows: project, agent, model, Σ total
tokens, the API-equivalent cost, context size, the last message, and time since it last
moved. The cost is what the session would have cost on the API, as a size to compare, not
a bill (`$?` when a model has no known rate; none for Codex). A Claude model newer than the price list is priced from
what Claude Code itself recorded it cost, once a session on it has ended.

## What you can do

- **Answer permission prompts.** A new prompt appears as a small card in the corner of
  the window, without taking focus, with the prompt's own choices (allow / don't ask
  again / deny). The same prompt shows in the open session's conversation, where ⌘Y /
  ⌘⇧Y allow or deny it. Questions (AskUserQuestion) and plan approvals work the same way.
  A Codex session started with **Ask** asks the same way: what its sandbox would refuse (a write
  outside the folder, the network) comes to the card as Yes / No, and what you type with a No is
  handed to the turn.
- **Send a message.** Enter in the panel's box sends it to that session: an idle one is
  resumed in place, a background one is continued, one open in a terminal is typed into.
  A chip in the send row changes that:
  - **Send after this work**: the message is held until the
    session is next idle, one per idle turn, in order. ⌥⏎ flips it for one send.
  - **Later**: the next message is held until a time you pick (in 10 minutes … 2 hours, or a time of day)
    and goes then as an ordinary message. Rally has to be open: one whose time came while it was closed
    goes when it is next open.
  - ⌘C (with nothing selected) takes back what you just sent.
  - A message starting with `!` runs in the session's bash mode, and a `! command` the agent suggests in its
    answer carries **▶ Run**: one click types it into the session's terminal (opened or resumed in the panel if need be),
    and its output lands in the conversation.
  - **+file** attaches files (paste and drop work too). **+camera** takes one photo, with this Mac's camera or an
    iPhone nearby, and attaches it; ＋ New has both.
- **Use the session's real terminal.** A Claude card's panel opens on `claude attach`
  for a background session, or **Resume here** for one that is not running.
  Codex and Antigravity sessions reopen with `codex resume` / `agy --conversation`.
  ⌘\ switches between the terminal and the conversation. Terminals run in a small host
  (`rally-ptyd`) that outlives the app, so quitting or updating Rally only detaches them.
  The strip at the bottom holds shells and splits (⌘J shows it, ⌘T opens a shell, ⌘D splits).
- **Start a new session** with **＋ New** (⌘N): pick an agent (claude, codex,
  antigravity), a folder, a model, and a permission mode (plan / accept edits / auto;
  bypass is never offered; Codex also has **Ask**, which runs the turn under `codex app-server`
  so its approval prompts reach the board, and cannot be combined with a worktree). Claude and Codex can start in a fresh git worktree, and
  ×2 / ×3 run the same ask side by side in separate worktrees; Claude can also be
  allowed to drive Chrome (`--chrome`). Files and pasted images can go with the message (a copy is
  put in the session folder's own `.rally/`, where the agent can read it without asking).
  A start the CLI turns down is shown as an error with the CLI's own words, not as started.
  **Later**, among the options, holds the start until a time you pick. Held starts are listed above the
  lanes until then, where one can be started now or cancelled (its words go back to ＋ New's box); one
  the CLI turned down at its time stays there with the CLI's words and is not tried again by itself.
  Rally has to be open at that time: one whose time came while it was closed starts when it is next open.
- **Send a request from any app.** **⌥⇧Space** opens a box in the middle of the screen (the app has to be running;
  the key is changed under **Settings** in the `?` list). Past sessions that match what you type show below it, found
  on this Mac, none of them picked.
  - **Enter** with nothing picked: one `claude -p --model haiku` call with no tools picks the session the request
    continues (or an earlier one to resume), or starts a new one in a trusted folder: sonnet as a rule, haiku for
    looking things up and small fixes, opus for design, production changes and reviews. A session's own model is not
    changed.
  - **↓ / ↑** pick one of the sessions shown (or click it), and Enter sends it there, with no model call.
  - The box closes at once. A line at the corner of the screen says where and in which model, and sends 5 seconds later;
    **Cancel** brings the box back with the words. What is not sent is said there too, and the words stay in the box.
  - A short approval (yes, go ahead) is not sent, and nothing is sent to a session waiting for a permission or an answer.
  - ⌘K keeps **the record** of where each request went.
  - `rally ask --text "…"` does the routing from a command, without the wait, and prints JSON (where, which model, the
    session id); `--dry-run` only says where it would go. It never sends back to the Claude Code session it is run from.
- **Follow subagents.** Subagents are nested under their parent: running ones, then the
  finished ones as its results. Click one to read its conversation.
- **Review what a session changed** (D): every file it wrote or edited, with git's diff.
- **Mark sessions done**, and ask a session what is still open
  (**Leftovers**, a `claude -p` read of the conversation's tail).
- **Keyboard.** ⌘K opens the palette: every session and every button, fuzzy-searched.
  ↑↓ move through cards, Enter opens, `/` in the box lists skills, `@` completes file
  names, `?` shows every key. Keys can be rebound (**Settings** in the `?` list).

## Supported agents

| agent | listed | conversation | send / start | answer prompts | panel terminal |
|---|---|---|---|---|---|
| Claude Code | yes | yes | yes | yes (hook above) | `claude attach` / resume |
| Codex CLI | yes | yes | yes (`codex exec`) | sessions started with **Ask** (`codex app-server`); the other modes run headless in a sandbox and cannot ask | `codex resume` |
| Antigravity (`agy`) | sessions Rally started | yes | yes (`agy -p`) | no (denied actions are named on the card) | `agy --conversation` |
| Gemini CLI | yes | no | no | no | no |
| Cursor | yes | no | no | no | no |

A card in **Working** counts down to when its turn is likely to end (`⏱ 5:55 left`), also at the top of its
panel. There is no way to know how hard a request is (its wording, length and the context size say nothing), so it is
estimated from how long earlier turns took: this session's, the folder's and everyone's, newer ones and ones with a similar
number of tool calls so far counting more, compared only with those that ran longer than this one already has. It changes as the turn goes on, and
says so when it runs longer than any before; when the usual range is wide it shows the range (about 2–15 min left), not one number.
It is right to within a factor of two about a third of the time (`node scripts/eta-backtest.js` replays the past to check
that; `rally eta-report` shows the live log).

Only transcripts modified within the chosen hours are read. The header also shows how
much of the Claude and Codex 5-hour and weekly allowance is left, when those numbers are
on disk.

## Privacy

- No account, no telemetry, no server of ours. The app listens on no port; it runs
  `node rally.js state` once per refresh. The CLI's browser server binds to 127.0.0.1,
  refuses other Hosts and cross-site requests, and answers only with the key in the URL it
  opens (kept by the page as a cookie), so another account or a container reaching loopback cannot use it.
- **Read:** the agents' transcripts (`~/.claude`, `~/.codex`, Gemini's and Cursor's
  stores), `claude agents --json`, and the rate limits Claude Code hands the status line (when set up above).
  Once per installed version, `claude --help` and `codex exec --help` are read too: if a flag Rally passes is no
  longer there, the board says so (and a start or send that fails right after an update names the update).
- **Written:** Rally's own files under `~/.rally/` (backlog, queue, run logs,
  attachments, caches; the folder is yours only). An agent is only written to when you send, start or finish.
  A file you attach is also copied into `.rally/` in the session's folder (it ignores itself in git).
  Board-run git commands turn off a repository's own filter and textconv drivers, so opening a card never runs them.
- **Camera:** on only while the sheet **+camera** opens is up (macOS asks for the permission the first time). The one
  photo you take is saved under `~/.rally/attachments/`; nothing else is recorded.
- **Update check:** once a day the app asks GitHub for this repository's latest release
  (`api.github.com/repos/sue738/rally/releases/latest`, with the app's version as its User-Agent). A newer one shows
  in the Rally menu and as one notification; no update is downloaded or installed. The same check fetches the model price list
  (`raw.githubusercontent.com/sue738/rally/main/lib/rates.json`), since prices change more often than the app is
  released: numbers only, kept at `~/.rally/rates.json` and used when dated later than the build's own.
  `RALLY_NO_UPDATE_CHECK=1` turns both off.
- Card titles and Leftovers are generated with your own `claude` CLI and count toward your
  usage (`RALLY_NO_ENRICH=1` turns titles off). So does the launcher's Enter with nothing picked / `rally ask`: each such request sends Claude the
  request, the trusted folders' paths, and for up to about 40 sessions their title, folder, first and last message and a
  matching line. Choices are kept in `~/.rally/route.json` (the request's first line only, once it is sent or cancelled).
  What the launcher searches (each session's title, folder and the start of what you typed) is kept in
  `~/.rally/launcher.json` on this Mac and sent nowhere.

## Building from source

Requires Xcode's command line tools.

```bash
cd app && ./build.sh          # dist/Rally.app for this Mac's architecture
./release.sh                  # release/Rally-<version>-{arm64,x86_64}.dmg + SHA256SUMS
```

`build.sh` bundles the official nodejs.org build (checked against its SHASUMS256.txt);
`RALLY_BUNDLE_NODE=0` leaves it out. `Casks/rally.rb` takes its checksums from
`SHA256SUMS`, and the version everywhere is `package.json`'s. The CLI has no
dependencies; the transcript readers are vendored in `lib/vendor/`.

## Tests

```bash
node test/test.js             # CLI, server, lanes, dispatch, queue …
node test/page.js             # the page's script against a stub DOM
app/selftest.sh [scenario]    # launches the real app on a fixture home and screenshots it
scripts/verify.sh             # the above in proportion to what changed: unit tests, a build, only the scenarios the changed files can reach
```

`scripts/verify.sh --plan` says what it would run and how long that takes (a looks-only change is a few
minutes, not the ten of the full run); `--full` runs every scenario, `--bg` runs detached and returns at once.

The selftest runs with its own `HOME`, made-up sessions (`test/fixtures/selftest-home.js`)
and a fake `claude`, so no real session is read or sent to.

## License

MIT
