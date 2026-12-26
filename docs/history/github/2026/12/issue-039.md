---
kind: "issue"
number: 39
title: "Hold the run while a release waits, and make one fix ticket for a red CI run"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:49Z"
closed_at: "2026-12-25T19:28:08Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/39"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #39: Hold the run while a release waits, and make one fix ticket for a red CI run

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:49Z, https://github.com/tmathura/antigravity-plugin-cc/issues/39

## Problem

- A backlog run must not raise the version again while a release waits. The table row for a publish (`.claude/skills/workflow-auto/SKILL.md:134`) does not say what happens when the fix ticket cannot be made. A "Not now" answer is only listed (`:129`).
- The release record has no result for "passed, not published yet" and no line for the owner's answer (`RELEASE.md:35`). After a summary, a session cannot tell where the release stands.
- `--latest=false` is used only for an `unsure` run (`RELEASE.md:294-297`).
- The CI run on `main` is checked only after a merge (`workflow-auto/SKILL.md:197-206`), not after a release run at the start of a run. "New tickets" (`:188-190`) and the red CI rule (`:211-214`) can both make a ticket for one failure.
- A CI fix ticket that fails again has no rule against a new try, but a release fix ticket has one.

tmathura/copilot-plugin-cc#248 and tmathura/copilot-plugin-cc#253 track these points there.

## Expected behaviour

- A release that waits for a fix ticket or for the publish answer stops a backlog run, and is listed under "For you".
- Each red CI run on `main` is checked once and gets at most one fix ticket.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Add the result `ready` and the line `publish answer` to the record. A resume reads both.
- "Publishing" adds `--latest=false` when a newer version has a release.
- Do not try twice to make the fix ticket without a search for the first one, so that no second ticket is made.
- Check the CI run also after a release run at the start, and when Setup stops early.
- "New tickets" leaves a red run on `main` to the red CI rule.
- A CI fix ticket that fails again waits for the owner, as a release fix ticket does.
- A release record that cannot be read stops the run and is listed under "For you".
- Run after #38 (same sections).

## Acceptance criteria

- [x] A fix ticket that could not be made, and a "Not now" answer, each stop a backlog run.
- [x] A resume goes on from `ready` and `publish answer`.
- [x] An older version is published with `--latest=false` when a newer release exists.
- [x] One red CI run never gets two fix tickets, and a failed CI fix ticket is not tried again by itself.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: the record gets the result `ready` and the line `publish answer`, "Result" looks for a fix ticket before it creates one, "Publishing" adds `--latest=false` when a newer version has a release, and `workflow-auto` has one rule for a red CI run on `main`. "New tickets" leaves such a run to that rule. A failed CI fix waits for the owner.
- From Codex: Step 9 of `workflow-manual` points to the same rule for the owner's answer.
- Codex finds the ticket of a red run by the run id, Claude by the merge commit. Taken: the merge commit, because each one has one CI run on `main`.
- Copilot also planned word tests for the texts. Not taken: such a test does not show that a rule works.
- Plan review: 4 rounds, last result needs-attention from both. Applied: one marker line `CI fix:` for both ways to make the ticket, matched only at the start of a line; one rerun for each CI run, also after a restart; `checked by owner` and `hold:` win over `ready`; an unknown or double answer publishes nothing; `publish answer: waiting`; a failed publish is not tried again by itself; a failed look for a newer release stops the publish; the manual workflow looks for a `ready` record before the branch; the CI check also after an early Setup stop. Rejected: Codex: more than 1000 issues: the repo has fewer than 100. Codex: a claim for two runs at the same time: one owner, one run at a time. Codex: old step 14 tickets with no `CI fix:` line: there are none. Codex: add a line to a CI ticket that is used again for step 14: the record holds the version, so no later run gets there. Codex: a session that ends between the hold and the CI check: rare, and the owner sees the hold. Copilot: a held step 14 ticket is not seen by the guard: it keeps its `Release fix:` line. loop ended: no finding changed a requirement or a contract
