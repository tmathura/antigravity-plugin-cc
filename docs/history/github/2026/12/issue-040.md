---
kind: "issue"
number: 40
title: "Bound the CI wait and tighten the checks before a merge"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:52Z"
closed_at: "2026-12-25T17:09:39Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/40"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #40: Bound the CI wait and tighten the checks before a merge

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:52Z, https://github.com/tmathura/antigravity-plugin-cc/issues/40

## Problem

- Step 9 waits with `gh pr checks <n> --watch` and has no time limit (`.claude/skills/workflow-manual/SKILL.md:249-250`). A check that never ends blocks the run, and under `workflow-auto` nobody sees it.
- A failed CI job always goes to **Fix first** in a manual run. Only `workflow-auto` runs an unrelated failed job again once (`workflow-auto/SKILL.md:180-182`).
- Nothing checks that the PR goes into `main` (`workflow-manual/SKILL.md:251`, `:292`).
- "A conflict that needs a decision" (`:263`) is not explained, and `workflow-auto` merges alone.
- GitHub sometimes does not start the CodeQL scan of a head. tmathura/claude-runway#58 met this. The PR then stays `BLOCKED` with no reason given.

See also tmathura/copilot-plugin-cc#194 and tmathura/copilot-plugin-cc#254.

## Expected behaviour

- The wait ends after 30 minutes. A check that is missing or still runs then is named, and the PR is not ready.
- In both modes, a failed job that the PR did not cause runs again once. A second failure is real.
- Only a PR into `main` is merged.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Use a background timer, as "Background calls" in `REVIEW-LOOP.md` says. Stop it when the wait ends.
- Move the rerun rule from `workflow-auto` to Step 9, and leave a pointer.
- Add `baseRefName` to the readiness check and to the check after the merge.
- Bringing the branch up to date: before you resolve a conflict, read the last commits of `origin/main` for that file. Ask when one side deleted the file, when logic or a published contract is in conflict, or when the history does not explain the choice.
- A missing CodeQL result is reported by name after the time limit. Do not add steps that start the scan: this repo has not seen the problem.
- Keep the rule that both CI jobs must be listed and passed.
- Run after #35 (same step).

## Acceptance criteria

- [x] The wait has a limit, and the outcome is written for both modes.
- [x] A manual run starts an unrelated failed job again once before it asks.
- [x] A PR into another base is never merged.
- [x] The text says which conflicts are asked.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: one background timer of 30 minutes, the rerun rule moves to Step 9 with a pointer in `workflow-auto`, `baseRefName` before and after the merge, the conflict cases of the issue, and no step that starts the CodeQL scan.
- From Codex: the wait goes on under the same timer when an expected check is not listed yet, and the base check follows copilot-plugin-cc, which has one already.
- Copilot also planned word tests for the skill text and a change in `docs/development.md`. Not taken: such a test does not show that a rule works, and the doc describes the ruleset, which does not change.
- Claude adds the question for a check that is missing after the wait (**Wait once more** / **Stop**), and waits for a higher `attempt` after a rerun, so that the old failure is not read again.
- Plan review: 3 rounds, last result approve from Copilot and needs-attention from Codex. Round 1, needs-attention from both. Applied: the wait after a rerun has a limit too (Codex, Copilot); the result is read from the run and not from the old check (Codex); only CI jobs run again, never a CodeQL scan (Copilot); another base stops the merge at the last check too (Codex). Rejected: Codex: no limit on the last read of the checks: a foreground call ends at the Bash limit. Codex: the base can change in the seconds before the merge: rare, and the check after the merge finds it. Round 2: approve from Copilot, needs-attention from Codex. Applied: after a rerun that passed, wait until the PR shows it; stop the timer of the rerun too; the answers of `workflow-auto` also cover the last check before the merge. Rejected: Codex: keep the last good read for when GitHub cannot be reached at the limit: rare, and the PR is not ready either way. Round 3: approve from Copilot, needs-attention from Codex. Applied: watch again when the rerun has not ended; the PR names the source commit. Rejected: Codex: an unrelated CI failure is not run again when CodeQL is missing until the limit: rare, and the PR is not ready either way. Codex: tests for a timeout and a rerun: this is text for Claude, with no code to test; the commands are run once by hand. loop ended: no finding changed a requirement or a contract
