---
kind: "issue"
number: 45
title: "Read every review thread and every finding in a Copilot review body"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:06Z"
closed_at: "2026-12-25T23:24:22Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/45"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #45: Read every review thread and every finding in a Copilot review body

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:06Z, https://github.com/tmathura/antigravity-plugin-cc/issues/45

## Problem

- Step 2 of the PR review loop reads `reviewThreads(first:100)` and does not check the total (`.claude/skills/workflow-common/PR-REVIEW-LOOP.md:46-51`). On a PR with more than 100 threads, the newest ones are not read.
- The table names only the "previously missed" list as findings in a Copilot review body (`:14`). A body can also hold a defect under "Needs a closer look", or an "open issues" list, with no thread.

tmathura/copilot-plugin-cc#185 tracks this there.

## Expected behaviour

The loop reads each thread and each finding in a Copilot review body.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Use `reviewThreads(last:100)` with `totalCount`. Read more pages when there are more than 100.
- A finding in a Copilot body is: a "Previously missed" item; a sentence under "Needs a closer look" that names a defect; an item of an "open issues" list.
- Not a finding: a file named only in the summary table or under "Files not reviewed"; a sentence that only asks a person to look at the change.
- Put the list in the file of the Copilot reviewer that #33 made.
- Run after #44 (same files).

## Acceptance criteria

- [x] The query uses `last:100`, checks `totalCount` and reads more pages when needed.
- [x] The reviewer file says what counts as a finding in the body and what does not.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: read the last 100 threads with `totalCount` and page backward for the rest, use the same rule for the reviews, the comments of a thread and the bot comments, and put the list of findings in a Copilot body in the reviewer's file.
- From Codex and Copilot: page the reviews and the bot comments too, not only the threads.
- Claude adds an item of a "resolved since last review" list to what is no finding, because the real reviews of this repo have such lists.
- Copilot adds tests that look for the words in the two files. Not taken: such a test only repeats the text. The query and the paging were run on real PRs instead.
- Plan review: 1 round, last result Codex needs-attention, Copilot approve. Applied: read every page before step 4, not only before the end of the loop (Codex). Rejected: Codex: say what happens when a page fails to load: a failed `gh` command shows its error, and the rule asks for as many entries as `totalCount` says. Codex: try the rule with a made-up "Needs a closer look" defect: it is a rule for a reader, and the ticket gives its words. loop ended: no finding changed a requirement or a contract
