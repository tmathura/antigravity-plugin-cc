---
kind: "issue"
number: 47
title: "Keep the reason for each change in the squash commit on main"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:12Z"
closed_at: "2026-12-26T00:49:44Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/47"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #47: Keep the reason for each change in the squash commit on main

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:12Z, https://github.com/tmathura/antigravity-plugin-cc/issues/47

## Problem

- The repo keeps the code, the specs and the changelog. The problem, the change, the testing, the plan comparison and the rejected findings of a merged PR are mainly on GitHub.
- The repo setting `squash_merge_commit_message` is `COMMIT_MESSAGES`, so a commit on `main` holds the messages of the branch commits, not the PR body.
- A plan made in Claude plan mode is not saved in the repo (`docs/development.md:17-18`).

tmathura/copilot-plugin-cc#162 solved this with a history export: a script of about 3,200 lines, about 3,800 lines of tests, and a second PR for each ticket. The owner asked for that export here on 2026-12-24, and #63 ports it. This ticket takes the part that is about the squash commit and the PR body.

## Expected behaviour

- A person with only a clone can read, for each new change, what changed, why, which options were dropped, what was checked and what is left open.
- Nothing private gets into a commit in this way.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- `gh pr merge --squash` gets the PR title and the PR body, with `--subject` and `--body-file`. The body file is the body that was checked and that GitHub shows.
- The setting `PR_TITLE` and `PR_BODY` covers a merge by hand. It changes the GitHub repo, so give the owner the command and do not run it without an answer. Under `workflow-auto`, list it under "For you".
- The squash commit no longer holds the round commits. So the PR body must hold each rejected finding of both loops, with its reason, before the merge.
- "PR body" (`REFERENCE.md:352-379`) gets: a "Not checked:" line under `## Testing`; the dropped options with their reason; and a `## State` section that says what is left open.
- Check the PR title and body before each create, edit and merge: no token, password, signed URL or private detail (a home folder path, an email address, a name of another project of the owner). Remove what you find.
- The title and the body must not hold words that make GitHub skip CI, because step 14 of the release run needs the CI run on `main`.
- A push that GitHub's push protection refuses stops the run. It is never tried again and never bypassed. This wins over "A step skill fails: retry once".
- Never put a session transcript or a memory file into a reviewer's prompt.
- Constitution, Principle IV: private details, not only credentials, stay out of the repo. Raise the version.
- Put a decision that belongs to no ticket in `docs/decisions/`, one short file for each. Make the folder only when there is a first record.
- Keep the attribution trailer in the squash commit.
- The export script, the raw copies, the pages and the backfill belong to #63, not to this ticket. #63 also needs the PR body as the record, the squash settings, the checks for secrets and `docs/decisions/`. Do each part once: the ticket that runs second uses what the first one made.
- Run after #46 and #40. Depends on #46

Scope change, 2026-12-24: the export is no longer left out of this repo. It has its own ticket, #63, because the owner asked for it.

## Acceptance criteria

- [x] The merge command passes the checked title and body. The PR body says how this was tried.
- [x] The PR body format has the dropped options, "Not checked:", `## State` and all rejected findings.
- [x] The check for secrets, private details and skip words runs before each create, edit and merge.
- [x] The owner has the command for the repo setting, and `REFERENCE.md:44` matches the final state.
- [x] A push that push protection refuses is not tried again under `workflow-auto`.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.



## Plan comparison

- All three (Codex, Copilot, Claude) agree: bring in only the `scan` command of the sister repo in `scripts/history.mjs`, which #63 extends later; a short `SENSITIVE-TEXT.md`; check each PR title and body before each create, edit and merge; pass the checked text to `gh pr merge`; a push that push protection refuses is never tried again; constitution 2.1.0; the repo setting is only given to the owner.
- From Codex: the attribution trailer is the end of the PR body itself, so the merged text is the text that GitHub shows. Claude first added it only at the merge.
- From Codex: a test of the merge command with a stub `gh`.
- Dropped: rely only on the repo setting `PR_BODY` (simpler, named by both reviewers). Then nothing ties the merged text to the checked text.
- Dropped, from Copilot: tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour.
- Dropped, from Copilot and the sister repo: a hold file that stops every later session after a refused push. The ticket gets the `question` label, so no later run takes it.
- Dropped: a script `history` in `package.json`. The command is called with `node`; #63 can add it.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: a failed read of the PR text stops the merge; the body is passed unchanged; the check runs on the final message file, just before each commit, also a merge commit; a public secret gets no comment on GitHub. Applied from Copilot: the last read also checks that the body still has its sections and the trailer. Rejected: Codex: a standing line for the repo setting in `workflow-auto`: the setting is changed once, and the run of this ticket lists the command for the owner. loop ended: no finding changed a requirement or a contract
