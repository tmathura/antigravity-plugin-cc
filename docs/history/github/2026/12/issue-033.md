---
kind: "issue"
number: 33
title: "Keep the reviewers in one list, with one file per reviewer"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:32Z"
closed_at: "2026-12-25T00:06:31Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/33"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #33: Keep the reviewers in one list, with one file per reviewer

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:32Z, https://github.com/tmathura/antigravity-plugin-cc/issues/33

## Problem

- The local reviewers are named in many places: `REVIEW-LOOP.md` (`:5-43`, `:57`, `:93-94`, `:116-118`), `REFERENCE.md` (`:16`, `:76`, `:202`, `:289-315`, `:368`), `workflow-manual` (`:3`, `:32`, `:61`, `:118`), `workflow-auto` (`:44-46`, `:127`, `:144`, `:178`) and `docs/development.md` (`:21`, `:27`, `:48-52`, `:56`).
- `PR-REVIEW-LOOP.md:17-41` mixes steps for all bot reviewers with steps for Copilot only.
- To add, change or remove a reviewer, you must find and edit all of these. Nothing says how to do it.

tmathura/copilot-plugin-cc#188 did this there.

## Expected behaviour

- One "Reviewers" section in `REFERENCE.md` is the only list. It has a table of local reviewers (Codex, Copilot CLI) and a table of online reviewers (Copilot on GitHub, CodeRabbit).
- Each reviewer has its own file, `.claude/skills/workflow-common/reviewers/<name>.md`.
- The loop files hold only shared rules for "each local reviewer" and "each online reviewer".

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- This ticket changes the structure only. The same four reviewers run as before.
- Each row gives the reviewer, its record name, its file, and what `workflow-auto` does when it is missing.
- A local reviewer file has these sections: readiness check and its fix; its calls for each kind of review; background call; wait and recover; verdict words; skip records; "Outside this file".
- An online reviewer file has these sections: how to request a review; how to wait and try again; skip records; how to read its review; "Outside this file".
- "Outside this file" lists each script, test and doc that names the reviewer. Copilot CLI is only a reviewer in this repo, not the product, so do not copy that list from the sister repo.
- The PR review loop gets the shared steps request, wait and read. Correct each pointer to a step number that moves.
- Write the steps to add and to remove a reviewer, and an empty **Removed reviewers** list.
- "Wait and recover": say what to do when a foreground call reaches the 600000 ms limit. The job can still run, so read it with `status` and `result`, and do not start the review again. Test first that the job survives the limit, and write the result in the PR.
- The constitution keeps its reviewer names (`:159`). List it under "Outside this file".
- Add a test: each row has its file, each file has its sections, and each path that a file names exists.
- The hook text names the `reviewers/` files. Update `tests/shared-settings.test.mjs`.
- Run after #32 (same pointers).

## Acceptance criteria

- [x] `REFERENCE.md` has both tables, the add and remove steps and the **Removed reviewers** list.
- [x] Each of the four reviewers has its file with all sections.
- [x] A grep in the PR body shows that no workflow skill and no part of `docs/development.md` names a reviewer as the tool that a step runs, outside the allowed places.
- [x] The recovery of a call that reaches the time limit is written, and was tested.
- [x] The new test passes.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- Planned blind: Codex and Copilot. No plan is missing.
- All plans agree on: translate the sister repo's change (tmathura/copilot-plugin-cc commit `40bdf4e`); two tables and the add and remove steps in `REFERENCE.md`; four files in `workflow-common/reviewers/`; request, wait and read as steps 1 to 3 of the PR review loop, with each pointer corrected; the constitution stays; `poll-reviews.mjs` keeps its behaviour; the hook and its test name the reviewer files; a new test for rows, files, sections and paths; not a release.
- Taken from Codex: test the time limit with a `task` call too, not only with `adversarial-review`; edit `workflow-pr`, `pr-and-merge.md` and `BUG-TRIAGE.md` as well.
- Different: both reviewers would test the full 600000 ms limit. Claude tests with a limit of 12 seconds, because the same step of the Bash tool acts at any limit. The PR says so.
- Different: Copilot leaves the comments of `poll-reviews.mjs` as they are if possible. They name the old "Bot reviewers" table, so they must change.
- Plan review (Codex and Copilot): 1 round, 8 findings, 5 applied. The recovery is tested for `task` and `adversarial-review` calls of both reviewers, with `status --wait` and `result`. `workflow-auto` is in the pointer sweep. Fixed counts ("both", "all three") go. The dropped request, `--no-copilot` and the rate-limit wait each have a named place. The test reads every table row, so a row with an empty cell fails. Rejected: Codex and Copilot: test the real 600000 ms limit: the same step of the Bash tool acts at any limit. Codex: ask the owner before the hook test changes: this issue asks for that change, and the old assertions stay. Copilot: assert the four exact rows: the test would be a second list of reviewers.

loop ended: no finding changed a requirement or a contract
