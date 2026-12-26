---
kind: "issue"
number: 32
title: "Load only the release run parts that workflow-auto needs at its start"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:29Z"
closed_at: "2026-12-24T20:46:38Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/32"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #32: Load only the release run parts that workflow-auto needs at its start

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:29Z, https://github.com/tmathura/antigravity-plugin-cc/issues/32

## Problem

- `workflow-auto` reads all of `RELEASE.md` at its start and after each summary (`.claude/skills/workflow-auto/SKILL.md:15-18`, `:75-78`). The file is 29,318 bytes, the largest of the workflow.
- At its start, it needs only the rules on the release record, Setup step 1 and the CI step. These are about 8,100 bytes.
- `RELEASE.md:10-11` also tells about an old PR of the sister repo.

tmathura/copilot-plugin-cc#172 made this split there, with a file `RELEASE-RECORD.md`.

## Expected behaviour

A run that does no release loads only the record rules. The rest of `RELEASE.md` is read when a release run starts, or when a release ticket writes its changelog entry.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Move "Record", Setup step 1 (with "Table as proof") and the CI step to `RELEASE-RECORD.md`. `RELEASE.md` points to them. Each rule is in one file only.
- Move the text as it is. Change no rule.
- Keep the release run of this repo: the throwaway home, the steps 0 to 14 and F1 to F5, the controlled checks, and the cleanup of the gate setting. Do not copy the step list of the sister repo. The CI step is step 14 here, and step 9 there.
- Remove the sentence about the old PR.
- Update each pointer: `REFERENCE.md:18` and `:329`, `workflow-auto` (`:16-18`, `:76`, `:92`, `:134`, `:203-204`, `:212`), the release points of `workflow-manual` Step 9, `docs/development.md:379-381`, the hook text and `tests/shared-settings.test.mjs`.
- Run after #31 (same pointers).

## Acceptance criteria

- [x] `workflow-auto` reads `RELEASE-RECORD.md` at its start, and `RELEASE.md` only for a release run.
- [x] No release rule was changed or removed. The PR body lists the moved parts.
- [x] The PR body gives the bytes that an auto start loads before and after.
- [x] Each pointer to a moved section leads to the new file, and the hook test passes.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- Planned blind: Codex and Copilot. Both gave a plan.
- All three agree on: a new file `RELEASE-RECORD.md` next to `RELEASE.md`, a pointer in `RELEASE.md` where each part was, and the same callers to change. Not `REFERENCE.md`, because each manual start would then load the parts too.
- Different: Copilot moves the text word for word and does not mention the pointers that cross the split. Codex moves the comment query of "Table" too, and names the step ids in "Table as proof". Without that, the check at the start still needs `RELEASE.md`.
- Taken from Codex: the query and the step ids in `RELEASE-RECORD.md`; a sentence for an older checkout that has no `RELEASE-RECORD.md`. Claude puts it only in the after-compaction hook: an older checkout also has the older `REFERENCE.md`, which names `RELEASE.md`.
- Plan review (Codex and Copilot): 1 round, 5 findings, all confirmed and applied, none rejected. "Result" and the section map of `workflow-auto` also get new pointers. The checks also trace the recovery of a table that was not posted, a table with a missing step, and a query that fails twice. `npm test` runs, and the PR lists the moved parts.

loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-24T09:23:29Z, https://github.com/tmathura/antigravity-plugin-cc/issues/32#issuecomment-8028041642

workflow-auto: waits for the owner

**Where it stopped:** Step 5 (test). The change is written in the worktree of `feature/32-load-release-record-only`. It is not committed, and there is no PR.

**Why:** `npm test` fails on this machine: 1 test of 873. `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

- The test is "SessionEnd returns within 1.5 s and its cleanup stops three running jobs, ..." in `tests/runtime-session.test.mjs`.
- It fails the same way on a copy of `main` (`2ec454a`), so this change did not cause it. The CI run of `main` passed.
- It passes when its file runs alone. It failed in each of the 4 full runs, and in a run of only the `runtime*` files.
- In the failed run that I looked into, two of the three jobs were still running 18 s after the hook, with the status `cancelled`. The likely cause is that the hook gives the stops 2 s (`STOP_WAIT_MS`), and one `taskkill /T` takes 1.1 to 1.9 s here even without the suite. About 1000 processes run on the machine.

**Decision needed:** how to go on.

1. Recommended: close old sessions or restart the machine, so that `npm test` can pass, then run the ticket again.
2. Accept this one known failure for #32, and let the CI jobs on Windows and Linux be the proof.
3. First open a ticket for the time limit of the session cleanup, because a busy user machine can leave jobs running in the same way.

Answer with a comment that starts `decision:`, and then remove the `question` label. Only the owner's comment counts. The next run stops at the uncommitted changes in the worktree, so say in the decision that it may go on with them.

***

**Comment** by `tmathura`, 2026-12-24T20:36:58Z, https://github.com/tmathura/antigravity-plugin-cc/issues/32#issuecomment-8045653317

decision: go on with this ticket, with the uncommitted changes in the worktree of `feature/32-load-release-record-only`.

- The tests may run in two parts: `tests/runtime-session.test.mjs` alone, then the other files. The PR then names the failure of the full run and #62.
- Merge when the reviews and CI pass.

Claude wrote this comment for the owner, from the owner's answer in the session on 2026-12-24.

Note: #62 was fixed on `main` (`75e041e`, v1.0.1) after the hold. So the branch first moves to that commit, and the full `npm test` runs. The two parts are used only if the full run still fails in that test.
