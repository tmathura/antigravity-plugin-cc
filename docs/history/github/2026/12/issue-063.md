---
kind: "issue"
number: 63
title: "Export the history of each ticket to the repo, as the sister repos do"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T23:28:48Z"
closed_at: "2026-12-26T12:02:14Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/63"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #63: Export the history of each ticket to the repo, as the sister repos do

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T23:28:48Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63

## Problem

- Much of the history of this repo is only on GitHub: the issue text, the PR bodies, the plan comparisons, the release run tables, and plans made in Claude plan mode. If the issues are lost, or the project moves, that history is gone.
- The repo setting `squash_merge_commit_message` is `COMMIT_MESSAGES`, so a commit on `main` does not hold the PR body.
- After #28 was merged (PR #61), no export ran, because this repo has no export step.
- tmathura/copilot-plugin-cc and tmathura/claude-runway both have a working export. It ran after many tickets there, and most of its faults are found.

#47 first left the export out because of its size. The owner asked for it on 2026-12-24, and #47 now points here.

## Expected behaviour

- After each merged ticket, its history is written to `docs/history/` in an export PR of its own, as the last step of the workflow.
- The changes that are merged already are filled in once (the backfill).
- A person or an agent with only a clone can read what changed, why, which options were dropped, what was checked and what is left open.
- Nothing secret or private gets into the record.

## Solution requirements

**How to work**

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- This is a port, not a new design. Copy from copilot-plugin-cc, the newest and most complete version. Then take the later fixes from claude-runway. Read both line by line, and list the files and commits in the PR (constitution, Principle II).
- Read "Sources" below before the plan. Do not plan again what is settled there.
- A review finding that is rejected in the body of tmathura/copilot-plugin-cc#212 is rejected here with the same reason, unless there is new evidence. Give that list to the reviewers from round 1. The plan of the first version took 102 rounds, and its code review 103.

**What to port**

- `scripts/history.mjs` with `npm run history -- export|build|check|scan`, and `tests/history.test.mjs`. Two constants are specific to the copilot repo: `REPO` (line 20) and `SHARED_SPEC` (line 1481; here `.specify/specs/002-antigravity-plugin-port`). Check the rest for other differences.
- `EXPORT.md` and `EXPORT-RECOVERY.md` in `.claude/skills/workflow-common/`, with their pointers in the workflow skills and in the file index of `REFERENCE.md`. Those files point to the split files of `workflow-manual` and to the reviewer list. This repo does not have them until #31 and #33, so point to what exists.
- The decision records 0001 to 0007 in `docs/decisions/`, the "History" section of `docs/development.md`, and the lines in `CLAUDE.md`.
- The constitution text that allows an export PR with no plan and no local review rounds. Raise the version.
- The backfill of all merged tickets and of the v1.0.0 release run.
- The settings `PR_TITLE` and `PR_BODY` for the squash commit change the GitHub repo. Give the owner the command, and do not run it without an answer.

**Known faults to fix in the first version**

| Fault | Where it is described | State there |
| --- | --- | --- |
| A session cannot find its own half-done export after a summary | tmathura/claude-runway#50, tmathura/copilot-plugin-cc#249 | Fixed in tmathura/claude-runway#56. Open in copilot |
| "1 merged changes" on the pages, "1 new sensitive finds" in the message | tmathura/claude-runway#35, tmathura/claude-runway#39, tmathura/copilot-plugin-cc#250 | Fixed in tmathura/claude-runway#38 and tmathura/claude-runway#44. Open in copilot |
| After a closed export PR, `workflow-pr` edits the closed PR and opens no new one | tmathura/claude-runway#60 | Open. Check it here |
| The export PR body says that the last check passed before that check ran. The exact PR title is not checked before the merge | tmathura/claude-runway#71 | Open. Check the copilot version |

**Faults of claude-runway that the copilot script was written to avoid.** Do not bring them back when you take a fix from claude-runway:

- draft releases in the public record, text of export PRs that is not checked, a PR from a fork taken for an export PR, a stop at more than 100 review threads, and no time limit on `gh` and `git` calls (tmathura/claude-runway#71);
- secrets that the check misses, such as `NPM_TOKEN=`, AWS keys, `Authorization: Bearer` and UTF-16 files (tmathura/claude-runway#70);
- text that goes to GitHub with no check, and `[skip ci]` in a PR body (tmathura/claude-runway#72).

**Left out**

- Reading only the changed items (tmathura/copilot-plugin-cc#177). claude-runway left it out on purpose (tmathura/claude-runway#71), and this repo is small.
- The search in memory files and session transcripts (tmathura/copilot-plugin-cc#163).

**Other tickets here**

- #47 also does the PR body as the record, the squash settings, the checks for secrets and `docs/decisions/`. Do each part once: the ticket that runs second uses what the first one made.
- #46 changes the form of the round records, and the export reads PR bodies. Check that `build` reads both forms.
- #62: some tests fail now and then on a loaded Windows computer. The new test file is large, so check the time of `npm test` before and after.

### Sources

Start with these:

- tmathura/copilot-plugin-cc#162 (ticket) and tmathura/copilot-plugin-cc#212 (PR, commit `c6eb234`): the script, tests, docs, decisions and backfill. The PR body holds the plan comparison, the dropped options and all rejected findings.
- tmathura/claude-runway#24 (ticket) and tmathura/claude-runway#26 (PR, commit `2190a31`): the first version, which copilot ported.

Later changes to `EXPORT.md` in copilot-plugin-cc:

- tmathura/copilot-plugin-cc#232 (`9eb870c`): `workflow-manual` in step files.
- tmathura/copilot-plugin-cc#234 (`64b9d80`): only the release run parts that are needed.
- tmathura/copilot-plugin-cc#236 (`40bdf4e`): the reviewer list.
- tmathura/copilot-plugin-cc#240 (`151a7d6`): rare cases removed, and `EXPORT-RECOVERY.md` split off. Take this version.

Export PRs to compare with:

- A normal one: tmathura/copilot-plugin-cc#216. The first ones: tmathura/copilot-plugin-cc#213 and tmathura/claude-runway#27.
- Failed ones: tmathura/copilot-plugin-cc#229 (no macOS runner; that job is paused here since #26) and tmathura/claude-runway#34 (a wrong plural, which led to tmathura/claude-runway#35).

**Scope change, 2026-12-26** (the owner said on 2026-12-25 to go with Claude's recommendations):

- The base of the port is claude-runway, not copilot-plugin-cc. The faults of claude-runway that this issue names are fixed there now, and `scripts/history.mjs` here is already its script without the export. Each protection that only copilot-plugin-cc has is taken too, or the PR says why not.
- The backfill is the first export, in the export PR of this ticket. So the PR of the port holds only files that a person can review.
- `EXPORT.md` has a short part on recovery. There is no `EXPORT-RECOVERY.md`: an export that is lost loses nothing, because the next one copies everything again.

## Acceptance criteria

- [x] `npm run history -- export`, `build`, `check` and `scan` work in this repo, and `npm test` runs `check`.
- [ ] Each merged PR has an entry in the record, and the v1.0.0 release run has one. (Met by the export PR of this ticket.)
- [x] The workflow makes the export PR as the last step of a ticket, also under `workflow-auto`.
- [x] After a summary, a session goes on with its own export. A branch of another run is not touched.
- [x] Each fault in the table is fixed, or the PR says why it does not apply. The tests cover the ones in the script.
- [x] `check` finds no secret and no private detail in the record.
- [x] No part that #47 also needs is done twice.
- [x] The PR lists the files and commits that were taken from both repos.
- [ ] The export of this ticket itself is merged.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: `export`, `build` and `check` go around the scan that is here; the text for the export PR and its recovery; the decision records 0001 to 0007; "History" in `docs/development.md`; an exception in the constitution; the known faults of the table are fixed; the owner gets the command for the squash settings; nothing under `plugins/antigravity/` changes.
- Different: the base. Codex and Copilot start from copilot-plugin-cc, as the issue says. Taken: claude-runway `main` (baded10). Its open faults (#60, #70, #71, #72 there) are fixed now, and the scan here is already its script. From copilot-plugin-cc come the shared spec folder and each protection that only that repo has.
- Different: the backfill. Copilot puts it in this PR. Taken: it is the first export, in the export PR of this ticket. So this PR has only text and code that a reviewer can read.
- Different: the recovery. Codex and Copilot take `EXPORT-RECOVERY.md`. Taken: a short part in `EXPORT.md`. An export that is lost or not clear loses nothing, because the next one makes all the files again.
- From Codex: the exact text of the PR is checked before the merge, and a head that changed makes the last check void.
- From Codex and Copilot: a test for both forms of the review records, and the time of the tests before and after.
- Dropped, from Codex: the first push and the cleanup with `--force-with-lease`. The settings here refuse each forced push. A plain push cannot overwrite the branch of another run.
- Plan review: 5 rounds, Codex needs-attention, Copilot approve, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8090019758. loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-26T09:32:00Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8089788111

Plan review round 1 (2026-12-26): Codex needs-attention, 7 findings; Copilot needs-attention, 2 findings

fixed: Codex: the merge checks of a ticket do not fit an export PR, and the plan does not say which ones hold

fixed: Codex: the first push does not name the rule for push protection, and the comment that closes the PR does not agree with the stop for a secret

fixed: Codex: the export before the merge does not get the same private words and known finds as the first one

fixed: Codex: a new export after a closed export PR stops at the question about the closed PR

fixed: Codex: the short test command does not run the check of the history

fixed: Codex, Copilot: no test has both forms of the review records

fixed: Codex: the acceptance boxes are ticked before the export that two of them need

fixed: Copilot: the plan does not say that the owner gets the command for the squash settings

***

**Comment** by `tmathura`, 2026-12-26T09:36:04Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8089860608

Plan review round 2 (2026-12-26): Codex needs-attention, 5 findings; Copilot needs-attention, 1 finding

fixed: Codex: the first push of an export comes before the check of the remote

fixed: Codex: nobody reads the exported text before the push, and a plain password matches no pattern

fixed: Codex: after a summary, a commit that is not pushed yet is not looked at, and the review loop gets the wrong head

fixed: Codex: one test that is here says that export is a wrong command

fixed: Codex: the plan does not name the tests for a failed read, a time limit and a public secret

fixed: Copilot: at most one export PR for a ticket does not agree with a new PR after a closed one

***

**Comment** by `tmathura`, 2026-12-26T09:38:49Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8089913323

Plan review round 3 (2026-12-26): Codex needs-attention, 5 findings; Copilot needs-attention, 2 findings

fixed: Codex: the read of the exported text uses a diff that does not show new files

rejected: Codex: with --ask-merge, the export PR merges without its own question: by design: the new text of the constitution says that the merge answer of the ticket covers its export PR, which holds only generated files, and the question on the ticket now says so

fixed: Codex: after a summary in the middle of a refresh, the worktree is not clean and the resume stops

fixed: Codex: the copy of the issue is made before its acceptance boxes are ticked

fixed: Codex: the plan does not say that the reviewers get the rejected findings of the sister repo from round 1

fixed: Copilot: nothing shows that the newest claude-runway script has every protection of the copilot-plugin-cc script

rejected: Copilot: the exported record has the text of the export PR from before its last edit: wrong: an export PR gets no copy in the record

***

**Comment** by `tmathura`, 2026-12-26T09:42:04Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8089970144

Plan review round 4 (2026-12-26): Codex needs-attention, 4 findings; Copilot needs-attention, 1 finding

fixed: Codex: after a refused push and a summary, the resume starts the export again and can push the same text

fixed: Codex: a resume of a merged ticket can make a second export PR

fixed: Codex: a summary in the middle of the cleanup of a failed export leaves the branch behind

fixed: Codex: the plan does not say where the export PR keeps the records of its review rounds

rejected: Copilot: with no EXPORT-RECOVERY.md, a lost record blocks the exports of later tickets: wrong: each ticket has its own export branch, so a branch that stays behind blocks only its own ticket, and the next export copies everything

***

**Comment** by `tmathura`, 2026-12-26T09:44:54Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8090019758

Plan review round 5 (2026-12-26): Codex needs-attention, 3 findings; Copilot approve, 0 findings

fixed: Codex: the stop for a secret does not name a find in the read before the commit

fixed: Codex: a summary between a commit and the write of its SHA leaves an export that the session does not know as its own

fixed: Codex: the cleanup of a failed export does not say what to do with a worktree that is not clean

loop ended: no finding changed a requirement or a contract

***

**Comment** by `tmathura`, 2026-12-26T12:02:46Z, https://github.com/tmathura/antigravity-plugin-cc/issues/63#issuecomment-8092466502

Acceptance criteria left open:

- Each merged PR has an entry in the record, and the v1.0.0 release run has one: the export PR of this ticket makes the entries.
- The export of this ticket itself is merged: it starts now, after the merge of PR #116.
