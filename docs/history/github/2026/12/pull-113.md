---
kind: "pull"
number: 113
title: "[#59] Post each plan review round on the issue"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T09:17:45Z"
closed_at: "2026-12-26T09:40:08Z"
merged_at: "2026-12-26T09:40:08Z"
merge_commit: "34855c0550a110d4393a31c92522dab7de86cfe7"
head: "feature/59-plan-review-round-comments"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/113"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #113: [#59] Post each plan review round on the issue

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T09:17:45Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113

## Problem

The rounds of a plan review were only in the files of one session. Another session could not see which findings were rejected and why, so the reviewers raised them again.

## Change

Workflow and docs text only. Not a release.

- `REVIEW-LOOP.md`, new section "The record of a plan review round": each round is one comment on the issue, in the form of a code review round.
  - The text is checked by `SENSITIVE-TEXT.md` before each post. A comment never starts with `decision:`.
  - Only comments of the owner of the repo count. With another login, the run stops before its first post. A read that fails twice stops the ticket.
  - The comments are read before each post, so no round gets two comments. A post that fails twice is kept and posted before the next one.
  - Rounds from before the issue are kept in a file and posted as soon as the issue exists.
  - From round 2 on, each local reviewer gets the rejected findings of all earlier rounds.
- "The end line" there: the line on the plan review in `## Plan comparison` stays the only proof that the review ended. It has the link of the last comment now.
- The PR body has a part on the plan review with its rejected findings, and `workflow-pr` compares it with the comments. So their reasons are in the commit on `main` too.
- `workflow-manual` (Step 1, Step 4, `resume.md`, Step 9), `workflow-auto` ("Not done"), `REFERENCE.md`, `SENSITIVE-TEXT.md` and `docs/development.md` follow the new rule.

**Translated** from tmathura/claude-runway, commit 82519ce88c1d2b139be554e8309efb8f96664aad (PR 189 there), and read line by line: `REVIEW-LOOP.md`, `REFERENCE.md`, `workflow-manual/SKILL.md` and `docs/development.md`.

Different from there:

- The end line keeps the form of this repo (`loop ended: ...`), and has the link of the last comment.
- The command that reads the comments is in the text.
- A round that stopped in the middle gets a comment too, and Step 9 reads its `not applied:` lines.
- This repo has no test of the workflow text, so the new rows of that test are not translated.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- The rule was used for the plan review of this ticket: its round is a comment on the issue. The command of the rule read it back. A second try found the comment and posted nothing.
- The same command with another login printed nothing, so a comment from another login is ignored.
- Walked through by hand: two rounds before the issue exists, a post whose answer was lost, a login that is not the owner, a resume after round 2 (it goes on with round 3 and gives the rejected findings to the reviewers), a post that fails, and more than one page of comments. The text decides each of them.
- Not checked: a real plan review that goes on in another session.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: one comment on the issue for each plan review round, in the form of a code review round; only comments of the owner's login count; the next number and the rejected findings come from them; the check of the text comes before each post; no `review-rounds.md`.
- From Codex: rounds from before the issue are posted as separate comments, in order, and a retry posts only the missing ones. Claude had one comment for all of them.
- From Codex: a round that stopped in the middle is posted too, and Step 9 reads its open findings.
- From Copilot: `docs/development.md` says it too.
- Dropped, from Copilot: a script with tests that reads the comments. One `gh api` call with a filter does it, and this ticket is optional.
- Source: tmathura/claude-runway did the same on 2026-12-26 (PR 189 there, commit 82519ce), after this plan was reviewed. The decisions here stay. The text is translated from there, and the PR lists the differences.
- Plan review: 1 round, Codex needs-attention, Copilot approve, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/59#issuecomment-8089169416. loop ended: no finding changed a requirement or a contract

## Review rounds
Plan review: 1 round.
- Rejected: Codex: a stop between the creation of the issue and its last queued comment: rare case: the plan review has ended by then and its result is in the issue, so only the history of rejected findings can be incomplete

Review round (`code-review`, Codex, Copilot): 3 rounds, last result Codex needs-attention, Copilot approve, code-review approve, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 3 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 5 findings; docs check approve, 0 findings; 4 fixed, 3 rejected.
- Round 2: Codex needs-attention, 2 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 1 finding; docs check needs-attention, 1 finding; 1 fixed, 3 rejected.
- Round 3: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review approve, 0 findings; docs check approve, 0 findings; 0 fixed, 1 rejected.
- Rejected: Codex: a round that could not be posted is lost when the session ends: rare case: the session stops and reports it, and one more round checks the findings again
- Rejected: Codex: when only the edit of the issue fails, a resume runs one more review round: by design: only the line in the issue ends the review, and one more round loses nothing
- Rejected: code-review: the rounds of a dropped plan count for the new plan of the same ticket: rare case: only the owner can ask for a new plan, and a reviewer can raise an old finding again when the new plan gives new evidence
- Rejected: Codex: the merge check does not read open findings of an old plan review in the issue body: rare case: no open issue has such a line, and the old records of merged tickets are not read again
- Rejected: Codex: a plan review that was skipped because no local reviewer is ready has no end line: rare case: a resume looks for ready reviewers again, and it skips the review again when there is none
- Rejected: Copilot: a plan review can end while a finding of an earlier round is open: by design: main has this rule already, and such a finding must be fixed or rejected before the PR is ready
- Rejected: Codex: with GH_REPO set, the post can go to another repo than the read: rare case: no step of the workflow sets it, and the other gh commands of the workflow have the same form

PR review: 2 rounds. Last review of each online reviewer: Copilot, no open issue, on e0dca33; CodeRabbit, not available (rate limited), on e0dca33.
- Round 1 (head 938a893): Copilot 1 finding. CodeRabbit: not available (rate limited). On the fixes: Codex 1 finding, Copilot CLI 1 finding, code-review 2 findings; 2 fixed, 3 rejected.
- Rejected: Codex: a missing comment of an earlier round is not noticed when the PR body is written: rare case: a round without a comment stops the plan review, so somebody must delete the comment later
- Rejected: code-review: a failed read of the comments can look like a ticket with no plan review: by design: the section that the text points to stops the run when the read fails twice
- Rejected: code-review: an open plan finding that is fixed later has no record that closes it: by design: REVIEW-LOOP.md asks for a later record, at the latest before Step 9
- Round 2 (head e0dca33): Copilot 0 findings. CodeRabbit: not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #59

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T09:17:52Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113#issuecomment-8089536392

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 7 minutes.**
> 
> [Check out review usage here](https://app.coderabbit.ai/dashboard/review-capacity?orgId=0b20bd7d-0a87-4a0b-9360-a3dc3b53d982).
> 
> <details>
> <summary><strong>View limit details</strong></summary>
> <dl>
> <dd>
> <br>
> 
> **Limit details:** You’ve used the included review currently available.
> 
> [Learn how review limits work](https://docs.coderabbit.ai/management/rate-limits).
> 
> **Review configuration:**
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog.svg" width="16" height="16" align="absmiddle" alt=""></picture> Run configuration</strong></summary>
> <dl>
> <dd>
> <br>
> 
> - **Source mode**: Auto
> - **Repository**: Unavailable
> - **Branch**: Unavailable
> - **File**: No configuration file from this repository applied
> - **Commit**: Unavailable
> - **Layers**: Organization UI
> - **Review profile**: CHILL
> - **Plan**: Advanced
> - **Run ID**: `0079f797-425b-4721-896f-f21696b2b2c7`
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
> <dl>
> <dd>
> <br>
> 
> Reviewing files that changed from the base of the PR and between 651515cbba5137189dae9a8b2c6937f3704ae937 and e0dca33344c8a240c3983e86fd3244c675c8cdf4.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 9</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-auto/SKILL.md`
> * `.claude/skills/workflow-common/REFERENCE.md`
> * `.claude/skills/workflow-common/REVIEW-LOOP.md`
> * `.claude/skills/workflow-common/SENSITIVE-TEXT.md`
> * `.claude/skills/workflow-manual/SKILL.md`
> * `.claude/skills/workflow-manual/pr-and-merge.md`
> * `.claude/skills/workflow-manual/resume.md`
> * `.claude/skills/workflow-pr/SKILL.md`
> * `docs/development.md`
> 
> </dd>
> </dl>
> </details>
> 
> </dd>
> </dl>
> </details>

<!-- end of auto-generated comment: rate limited by coderabbit.ai -->

<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=113)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

<details>
<summary><strong>Share</strong></summary>
<dl>
<dd>
<br>

- [X](https://twitter.com/intent/tweet?text=I%20just%20used%20%40coderabbitai%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20the%20proprietary%20code.%20Check%20it%20out%3A&url=https%3A//coderabbit.ai)
- [Mastodon](https://mastodon.social/share?text=I%20just%20used%20%40coderabbitai%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20the%20proprietary%20code.%20Check%20it%20out%3A%20https%3A%2F%2Fcoderabbit.ai)
- [Reddit](https://www.reddit.com/submit?title=Great%20tool%20for%20code%20review%20-%20CodeRabbit&text=I%20just%20used%20CodeRabbit%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20proprietary%20code.%20Check%20it%20out%3A%20https%3A//coderabbit.ai)
- [LinkedIn](https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fcoderabbit.ai&mini=true&title=Great%20tool%20for%20code%20review%20-%20CodeRabbit&summary=I%20just%20used%20CodeRabbit%20for%20my%20code%20review%2C%20and%20it%27s%20fantastic%21%20It%27s%20free%20for%20OSS%20and%20offers%20a%20free%20trial%20for%20proprietary%20code)

</dd>
</dl>
</details>

<!-- tips_end -->

***

**Review (COMMENTED, on commit `938a893489cfb4d33a32f9a75ee7160a2126543a`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T09:21:24Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113#pullrequestreview-6513592463

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

PR-body generation omits plan-review comments, so rejection reasons can be missing from the squash commit after a resumed session, violating the required local-history record.

<details open>
<summary><strong>1 open issue</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Preserve plan-review rejection reasons in PR body](https://github.com/tmathura/antigravity-plugin-cc/pull/113#discussion_r5059821360) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

This documentation-only change records plan-review rounds on issues so later workflow sessions can recover prior decisions.

**Changes:**
- Defines owner-only round comments, safe posting, retries and numbering.
- Restores prior findings on resume and checks unresolved findings before merge.
- Keeps the issue’s plan-review end line as the completion record.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Documents persistent plan-review records. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Integrates recording into planning steps. |
| `.claude/​skills/​workflow-manual/​resume.md` | Restores review progress from comments. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Checks unresolved plan-review findings. |
| `.claude/​skills/​workflow-common/​SENSITIVE-TEXT.md` | Requires checks before posting comments. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Defines recording, retry and completion rules. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Connects shared guidance to round records. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Records interrupted plan-review rounds. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `e0dca33344c8a240c3983e86fd3244c675c8cdf4`)** by `tmathura`, 2026-12-26T09:34:20Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113#pullrequestreview-6513645879

_(empty)_

***

**Review (COMMENTED, on commit `e0dca33344c8a240c3983e86fd3244c675c8cdf4`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T09:36:43Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113#pullrequestreview-6513656274

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

The review identifies no active issues requiring changes to the workflow instructions or documentation.

**No open issues** 🎉

<details>
<summary><strong>1 resolved since last review</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Preserve plan-review rejection reasons in PR body](https://github.com/tmathura/antigravity-plugin-cc/pull/113#discussion_r5059821360)
</details>

<sub>Review effort: Balanced</sub>

***

**Review thread on `.claude/skills/workflow-common/REVIEW-LOOP.md` line 165 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-26T09:21:24Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113#discussion_r5059821360

After a session resumes before opening the PR, plan-review rejection reasons can be omitted from the squash commit: `workflow-pr`’s Body steps read the issue body, round commits and existing PR body, but not the new issue comments. This summary preserves only verdicts and a link, leaving those reasons out of the local history required by `docs/development.md`’s “Where the reason is kept” rule. Update PR-body generation to read the owner’s counted plan-review comments and carry their rejected findings and reasons into the PR body.

***

**Reply in the thread** by `tmathura`, 2026-12-26T09:34:20Z, https://github.com/tmathura/antigravity-plugin-cc/pull/113#discussion_r5059866338

Fixed. The PR body has a part on the plan review now, with its number of rounds and each rejected finding, and `workflow-pr` compares it with the owner's comments on the issue before the body is written.
