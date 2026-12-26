---
kind: "issue"
number: 106
title: "Write each session variable once, not at each start of the hook"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-26T04:52:56Z"
closed_at: "2026-12-26T14:25:26Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/106"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #106: Write each session variable once, not at each start of the hook

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T04:52:56Z, https://github.com/tmathura/antigravity-plugin-cc/issues/106

## Problem

The plugin's `SessionStart` hook writes its variables to the file in `CLAUDE_ENV_FILE`. It always adds lines at the end (`appendEnvVar` in `plugins/antigravity/scripts/session-lifecycle-hook.mjs`). Claude Code runs this hook at the start of a session, and again after each summary, each `/clear` and each resume. So the same lines are added again each time.

Claude Code puts the content of this file in front of each Bash command. On Windows, the length of one command is limited. In a long session, the Bash tool then refuses to run: "it is too long to hand to the shell on Windows in one piece".

Seen on 2026-12-26 in a session of about a day. codex-plugin-cc, where our code comes from, had written its three lines 17 times (6460 bytes), and Bash accepted only very short commands. Our hook adds the lines in the same way. In that session our own lines were not there, because this plugin was not installed.

## Expected behaviour

The file holds each variable of this plugin once, however many times the hook runs. The newest value wins.

## Solution requirements

- Planning: Spec Kit bug triage. The fix is in `plugins/antigravity/`, so this is a patch release.
- Fix it in `appendEnvVar`, for each variable that the hook writes.
- Lines of other plugins or of the owner in the same file are never changed or removed.
- A value that did not change adds nothing.
- Look first whether upstream or copilot-plugin-cc has a fix.

## Acceptance criteria

- [x] A test runs the hook several times with the same input: each line is there once. The test is seen to fail before the fix.
- [x] A test runs the hook with a new value: a shell that reads the file gets the new value.
- [x] Other lines in the file stay as they are.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: `appendEnvVar` always adds a line and never looks at the file. It now takes out its own old lines, adds the new one, and writes nothing when the one line is right already. All other text stays as it is. It is a patch release, 1.0.3.
- All three agree that "add the line only when it is not there" is not enough: a value that changes and changes back would give the wrong one.
- From Copilot: use `writeFileAtomic` of the repo for the write, and add one line to the README section "Differences from the Codex plugin".
- From Codex: a file that holds old copies already is cleaned at the next start, and a shell proves the newest value.
- From Claude: match the whole export that the hook writes, and not each line that starts with `export NAME=`. A value with a line break would leave half a value and a quote behind, and that breaks each Bash command.
- Dropped, from Codex: read the file again and try once more when it changed in between. Claude Code gives each hook a file of its own, and the plugin has one hook that writes to it.
- Not in this ticket: codex-plugin-cc and copilot-plugin-cc have the same fault. The owner gets it in the report.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/106#issuecomment-8094862434. loop ended: no finding changed a requirement or a contract

Bug notes: .specify/bugs/106-write-session-variables-once/

***

**Comment** by `tmathura`, 2026-12-26T14:03:56Z, https://github.com/tmathura/antigravity-plugin-cc/issues/106#issuecomment-8094862434

Plan review round 1 (2026-12-26): Codex needs-attention, 4 findings; Copilot needs-attention, 4 findings

fixed: Codex, Copilot: the tests put the line break only in the new value, so the removal of an old copy with a line break is not tested. The old copies in the test have one now

fixed: Codex, Copilot: no test covers a write that fails. A new test makes the rename fail, and the assessment says what the file holds when only the second write fails

rejected: Codex, Copilot: the match can take out a line of another program, also one inside a longer text: rare case: it must set a variable with this plugin's own name, in the exact form of the hook. The assessment names this limit

rejected: Codex: a later line that sets the same variable in another form wins over the hook's line: rare case: the names belong to this plugin, and only its hook writes them. The issue asks that other lines stay

rejected: Codex: a last line with no line end is joined with the new line: rare case: `main` does the same, and Claude Code gives the hook a file of its own

rejected: Copilot: `fix.md` and `test.md` are not in the list of files: wording only: the bug triage always writes them

loop ended: no finding changed a requirement or a contract
