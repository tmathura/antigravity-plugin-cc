---
kind: "issue"
number: 35
title: "Remove rules for rare cases from the workflow skills"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:38Z"
closed_at: "2026-12-25T10:03:20Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/35"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #35: Remove rules for rare cases from the workflow skills

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:38Z, https://github.com/tmathura/antigravity-plugin-cc/issues/35

## Problem

The Markdown files of the workflow skills and of `spec-review-page` hold 145,070 bytes (commit `ec51735`, 2026-12-23): `RELEASE.md` 29,318, `REFERENCE.md` 25,788, `workflow-manual` 20,050, `workflow-auto` 17,779, `spec-review-page` 13,933, `REVIEW-LOOP.md` 10,011, `workflow-ticket` 7,879, `PR-REVIEW-LOOP.md` 7,392, `workflow-branch` 4,436, `BUG-TRIAGE.md` 3,228, `workflow-commit` 3,171 and `workflow-pr` 2,085. Many rules cover rare cases or tell a story. For example:

- `workflow-manual/SKILL.md:80-86` handles branches older than the workflow skills;
- `spec-review-page/SKILL.md:23-26` tells why the skill was made;
- `REFERENCE.md:269-278` gives the full retry steps of a failed page build;
- `workflow-ticket/SKILL.md:56-108` takes about half of its file to add a number to a folder name.

tmathura/copilot-plugin-cc#199 made this cut there. Its text still grew overall, because other tickets added text before the cut was measured.

## Expected behaviour

- A rule for a rare case is deleted. One sentence in each skill covers what is left: "A case not covered here: stop and ask."
- A recovery path that needs exact steps is in a file that is read only when the case comes up.
- These stay: the normal path; the rules for an action that cannot be undone (merge, push, publish, delete); each text that a script reads.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Files: `.claude/skills/workflow-*/` and `.claude/skills/spec-review-page/SKILL.md`. In `RELEASE.md`, cut only stories and repeated text.
- In `workflow-auto`, the sentence adds that such a case is Not done.
- Put the recovery steps in `RECOVERY.md`, with a row in the file table of `REFERENCE.md`.
- Keep these: paste the text of files outside the repo into a reviewer's prompt file (`REFERENCE.md:303-305`); the CI job check of Step 9; the rules that this repo added for `agy`.
- Add a test: each workflow skill has the sentence, and each pointer to a section leads to a real heading.
- Give three sizes in the PR body: the base of 145,070 bytes at `ec51735`, the size before this ticket, and the size after it. Count new files too.
- Run after #34, and before any later ticket that adds workflow text.

## Acceptance criteria

- [x] The files are at least 10% smaller than just before this ticket, and smaller than 145,070 bytes. If the second target cannot be met, the PR body says why.
- [x] Each workflow skill has the "stop and ask" sentence, and the test checks it.
- [x] No rule about a merge, a push, a release or a cleanup was removed. The PR body lists each passage that was removed or moved.
- [x] No skill text tells the story of an old ticket.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

Claude, Codex and Copilot each wrote a plan from this issue alone.

- **All three agree:** Claude plan mode, no release. The text in scope holds 175,541 bytes before the change and 145,070 at `ec51735`. Exact recovery steps for a lost subagent report and a failed page build move to `RECOVERY.md`, with a row in the file table of `REFERENCE.md`, and the trigger stays in the normal path. Each of the seven skills gets the "stop and ask" sentence. `RELEASE.md` loses only stories and repeated text. The rule to paste text from outside the repo, the CI job check of Step 9 and the `agy` rules stay.
- **Differences:** Codex and Copilot put the shared "Wait and recover" of the local reviewers in `REVIEW-LOOP.md`. Claude put it in `RECOVERY.md`, because this issue asks for recovery steps there and they are read only when the case comes up. `RECOVERY.md` was kept. Each reviewer file keeps its heading, with a pointer.
- **Taken from the others:** the new tests go in `tests/shared-settings.test.mjs` and also read the after-compaction hook (both); the pointer "Branch rules" becomes "Repo" (Codex); each cut is sorted as normal path, rare case, exact recovery or irreversible action (Copilot).
- **Plan review:** 1 round, Codex `needs-attention`, Copilot `needs-attention`. Applied: `workflow-pr` points to the page restore steps in `RECOVERY.md` (both); the pointer test also resolves the hook's nested pointer "After a summary" in "Subagents", and that label stays in `REFERENCE.md` (both); the sentence in `workflow-auto` says that a row of its answer table comes first (Codex); the three sizes are measured with new files counted and go in the PR body (Codex). Rejected: Codex: keep the merge steps for a branch that is older than the workflow skills: this issue names that rule as one to delete, a short "stop and ask" stays, and "Bring the branch up to date" keeps the merge rules. Codex: test the restore-and-push decision: it is prose that an agent reads, so a test could only repeat its wording.

loop ended: no finding changed a requirement or a contract
