---
kind: "issue"
number: 91
title: "Stop the Codex server of a worktree when its ticket is cleaned up"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-25T20:34:34Z"
closed_at: "2026-12-25T21:13:47Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/91"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #91: Stop the Codex server of a worktree when its ticket is cleaned up

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T20:34:34Z, https://github.com/tmathura/antigravity-plugin-cc/issues/91

## Problem

Codex keeps a server process (`app-server-broker.mjs serve --cwd <folder>`, about 200 MB with its child processes) for each folder in which it ran. Its own `SessionEnd` hook stops only the server of the folder in which the session ends. The "Cleanup" of `.claude/skills/workflow-branch/SKILL.md` removes the worktree of a merged ticket but leaves its server running.

Seen on 2026-12-25 on the owner's Windows PC:

- After nine merged tickets, nine such servers still ran, and Claude Code stopped five background commands because the memory was low.
- For each of these nine tickets, `git worktree remove` ended with "Permission denied", and an empty folder stayed behind. For #41 the server was stopped first. Then the command ended with exit 0, and no folder stayed.

The text says that VS Code locks the folder. The sister repos have no ticket for this (searched on 2026-12-25).

## Expected behaviour

The cleanup of a ticket leaves no reviewer process of its worktree, and the worktree folder is gone.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- Put the step in "Cleanup" of `workflow-branch`, before `git worktree remove`. What is special to Codex goes in `reviewers/codex.md`.
- Stop only the server of this ticket's worktree. Never stop one of another folder, session or repo.
- Prefer Codex's own way to end it: its hook script `session-lifecycle-hook.mjs SessionEnd` with the worktree's path as `cwd` and the plugin's data folder. Do not use `taskkill` or another command of one system in the text.
- A cleanup without Codex, or with no server, goes on without an error.
- Check whether the Copilot CLI reviewer leaves such a process too.
- Correct the text on the folder that VS Code locks.

## Acceptance criteria

- [x] After a cleanup, no Codex server of that worktree runs, and those of other folders still run.
- [x] `git worktree remove` ends with exit 0 on Windows after a Codex review in the worktree.
- [x] The cleanup works when Codex is not installed or has no server.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree on the cause, on the two files (`workflow-branch` for the order, `reviewers/codex.md` for what is special to Codex), and that Copilot CLI leaves no such process.
- Codex and Copilot use Codex's `SessionEnd` hook, as this issue prefers. Claude sends the shutdown message with Codex's own functions. Taken: the message, because the hook also stops the process with the stored number, and after a restart of the PC that can be another program.
- Copilot also planned word tests for the texts. Not taken: such a test does not show that the command works. It is tried for real instead.
- Plan review: 1 round, last result needs-attention from both. Applied: the command fails when the server still answers after about 10 seconds; the old record is removed after a good run; one line for each principle in the constitution check. Rejected: Codex: the record can be in another data folder: Codex sets its folder at each session start, so a run finds the records that it made. A few older records on this PC are in the Temp folder; for these the command says that it found no record. Codex: another session can use the same worktree: its ticket is merged. Codex: no proof without Codex: the readiness check then prints no folder, and there is no command to run. Copilot: the cleanup goes on when the command fails: it is named in the report, and a failed cleanup must not stop a merged ticket. loop ended: no finding changed a requirement or a contract
