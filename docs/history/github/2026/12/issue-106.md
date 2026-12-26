---
kind: "issue"
number: 106
title: "Write each session variable once, not at each start of the hook"
state: "open"
state_reason: null
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-26T04:52:56Z"
closed_at: null
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/106"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria"]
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

- [ ] A test runs the hook several times with the same input: each line is there once. The test is seen to fail before the fix.
- [ ] A test runs the hook with a new value: a shell that reads the file gets the new value.
- [ ] Other lines in the file stay as they are.
- [ ] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.
