---
kind: "pull"
number: 111
title: "[#56] Tick the acceptance criteria after the merge"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T07:39:03Z"
closed_at: "2026-12-26T08:00:23Z"
merged_at: "2026-12-26T08:00:23Z"
merge_commit: "36a444926b80af54e820933b8ff1a14773fb1290"
head: "feature/56-tick-criteria-when-done"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/111"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #111: [#56] Tick the acceptance criteria after the merge

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T07:39:03Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111

## Problem

- `docs/development.md` said "Do not tick the acceptance boxes". So a closed issue did not show which criteria were met.
- The check before a merge (Step 9) did not look at the criteria, at open tasks in `tasks.md`, or at the results in `fix.md` and `test.md`.
- When a review changed a criterion, no rule said to change the issue too.

## Change

Workflow and docs text only. Not a release.

- `docs/development.md`, "Tickets": a box is ticked after the merge, when the PR shows that the criterion is met. One that is not met keeps its open box, and one comment on the issue says why. An issue closed as duplicate, invalid or not planned keeps its boxes open. The issue also follows a change of a criterion or the scope that comes from a review.
- `pr-and-merge.md`, Step 9. A PR is ready only when:
  - each criterion is met, with its proof in the PR body, or has a `Not met:` line there;
  - each task in `tasks.md` is done. Work for after the merge is a criterion, not a task (`REFERENCE.md`, "Spec Kit");
  - `fix.md` is `applied` and `test.md` is `verified`, or `partial` where `BUG-TRIAGE.md` allows it and the PR body says why;
  - no issue that the ticket depends on is open.
- `pr-and-merge.md`, after the merge, also on a resume: the met criteria are ticked, after the release step, so that a criterion that the release meets is ticked too. `RELEASE.md` and `RELEASE-RECORD.md` point there after a later publish. The steps stop when the issue cannot be read or is empty, or when somebody edited it in between. The issue has at most one comment on open criteria, and it is kept up to date. A second run changes nothing and posts nothing.
- `pr-and-merge.md`, "To merge": each readiness check that fails stops the merge, not only a changed head or a failed CI check.
- `REFERENCE.md`, "PR body": the `Not met: <criterion>: <reason>` line under **State**. It is only for a criterion that can be met only after the merge, that the owner agreed to leave open, or that falls away because an upstream port has the verdict `invalid`.
- `workflow-manual`: the issue is compared with the plan when the plan review ends, and the docs check uses the criteria in every planning mode. `workflow-auto`: such a line goes under "To verify".
- The boxes of the closed issues are ticked: all 48 issues that are closed today, from what their merged PRs show. One box stays open, the first one of #2, with a comment: ACP was compared from its docs only, with no live run.

No sister repo has this yet, so nothing is translated.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- Each closed issue was read again after the edit. Only its box lines changed (`diff` with the saved old text). On #1 the steps ran twice: the second run changed nothing and posted nothing.
- Walked through by hand: a criterion that can be met only after the merge, an open task, a `partial` in `test.md`, an open dependency, an upstream port with verdict `invalid`, an issue that somebody edits between the read and the write, a comment that was posted before the session was lost, and an issue closed as not planned. The text decides each of them.
- Not checked: the new steps on a ticket with a planning folder. #101 is the first one.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: `docs/development.md` gets the rule for ticking; Step 9 checks the criteria, `tasks.md`, `fix.md`, `test.md` and the issues that the ticket depends on, before the question and again at the merge; the PR body holds the reason for a criterion that is not met; the issue is changed when the plan review changes a criterion; the boxes are ticked after the merge, with one comment for the open ones; a second run changes nothing; the closed issues are done in the same way.
- Different: Claude's first plan had a small script with tests for the box edit. Dropped, as Codex and Copilot say: it is a small edit that runs once for each ticket, and a `diff` shows that only box lines changed.
- From Codex: a resume of a merged ticket ticks the boxes too, and the ticket draft is changed when there is no issue yet.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from both: the live issue body is read again just before the write. Applied from Codex: the checks of `fix.md`, `test.md` and `tasks.md` hold only for a ticket that has them; the body that goes into the merge is checked for the criteria; the comment is looked up on all pages. Applied from Copilot: a rewrite of the PR body keeps the `Not met:` lines; an issue closed as not planned is left alone on a resume. Rejected: Codex: a reason in the PR is enough for a criterion that is not met: by design: less scope needs the owner's answer since #51; five files: wrong: the limit is only for a manual run. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 3 rounds, last result Codex needs-attention, Copilot approve, code-review needs-attention, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 4 findings; Copilot needs-attention, 3 findings; code-review needs-attention, 5 findings; docs check approve, 0 findings; 7 fixed, 3 rejected.
- Round 2: Codex needs-attention, 2 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 4 findings; docs check needs-attention, 1 finding; 5 fixed, 0 rejected.
- Round 3: Codex needs-attention, 3 findings; Copilot approve, 0 findings; code-review needs-attention, 2 findings; docs check approve, 0 findings; 2 fixed, 3 rejected.
- Rejected: Codex: the text of a merged PR can be edited before a resume reads it: rare case: only the owner can edit it, and such an edit is the owner's decision
- Rejected: Codex: an edit of the issue between the compare and the write is lost: rare case: the two commands run one after the other, and GitHub has no conditional write for an issue
- Rejected: Copilot: a failed read of the comments loses the reason comment: wrong: a step that fails twice is named in the report, and a resume does the step again
- Rejected: Codex: a session that stops between the finished release record and the ticking leaves the boxes open: rare case: these two steps follow each other, only boxes are missed, and a resume of the ticket ticks them
- Rejected: Codex: a lost answer of GitHub can lead to a second comment: rare case: the second comment does no harm
- Rejected: Codex: an upstream port with the verdict invalid needs the owner's agreement for each criterion that falls away: by design: "Upstream port" in BUG-TRIAGE.md gives such a port its own path with no question

PR review: 2 rounds. Last review of each online reviewer: Copilot, no open issue, on 6cb5591; CodeRabbit, not available (rate limited), on 6cb5591.
- Round 1 (head 0b5e821): Copilot 1 finding. CodeRabbit: not available (rate limited). On the fixes: Codex 2 findings, code-review 1 finding, Copilot CLI approve; 3 fixed, 1 rejected.
- Rejected: Codex: a new try after an edit of the issue does not read again why it is closed: rare case: the merge has closed the issue already, and somebody must edit it and close it for another reason between two commands
- Round 2 (head 6cb5591): Copilot 0 findings. CodeRabbit: not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #56

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T07:39:09Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111#issuecomment-8087804317

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 5 minutes.**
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
> - **Run ID**: `266d15a8-cf7f-4843-b00e-f7f47b254335`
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
> Reviewing files that changed from the base of the PR and between 505f3b15b5b4b347f5045fd206f5f57e66e18576 and 6cb559135e8f4e2bf8c1709bef58743dbd7e9261.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 7</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-auto/SKILL.md`
> * `.claude/skills/workflow-common/REFERENCE.md`
> * `.claude/skills/workflow-common/RELEASE-RECORD.md`
> * `.claude/skills/workflow-common/RELEASE.md`
> * `.claude/skills/workflow-manual/SKILL.md`
> * `.claude/skills/workflow-manual/pr-and-merge.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=111)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `0b5e8214f62d0874c6a066e441a4eb3da07f412d`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T07:43:11Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111#pullrequestreview-6513187809

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

Point 8 lacks a fresh read of state and stateReason, so direct calls after a later publish can bypass the NOT_PLANNED/DUPLICATE guard.

<details open>
<summary><strong>1 open issue</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Read state before point 8 guard](https://github.com/tmathura/antigravity-plugin-cc/pull/111#discussion_r5059482602) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

This documentation-only PR strengthens the ticket workflow’s merge checks and records completed acceptance criteria after merging.

**Changes:**
- Checks acceptance criteria, planning files, and dependencies before merging.
- Updates acceptance boxes after merges and later releases.
- Keeps issue criteria aligned with reviewed plans and records unmet criteria.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Defines acceptance-box and scope-update rules. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Aligns issue criteria with plans and reviews. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Adds readiness checks and post-merge checkbox updates. |
| `.claude/​skills/​workflow-common/​RELEASE.md` | Updates acceptance boxes after publishing. |
| `.claude/​skills/​workflow-common/​RELEASE-RECORD.md` | Connects recovered releases to checkbox updates. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Defines deferred criteria and `Not met:` records. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Handles unmet criteria and readiness failures. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `6cb559135e8f4e2bf8c1709bef58743dbd7e9261`)** by `tmathura`, 2026-12-26T07:54:22Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111#pullrequestreview-6513239190

_(empty)_

***

**Review (COMMENTED, on commit `6cb559135e8f4e2bf8c1709bef58743dbd7e9261`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T07:57:03Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111#pullrequestreview-6513249244

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for the documentation-only ticket workflow changes.

**No open issues** 🎉

<details>
<summary><strong>1 resolved since last review</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Read state before point 8 guard](https://github.com/tmathura/antigravity-plugin-cc/pull/111#discussion_r5059482602)
</details>

<sub>Review effort: Balanced</sub>

***

**Review thread on `.claude/skills/workflow-manual/pr-and-merge.md` (resolved, outdated)** by `copilot-pull-request-reviewer`, 2026-12-26T07:43:10Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111#discussion_r5059482602

Please read `state,stateReason` at the start of point 8 rather than relying on point 6. `RELEASE.md:206–208` and `RELEASE-RECORD.md:78` invoke this point directly after a later publish, without running point 6, so those paths lack the state needed to enforce the `NOT_PLANNED`/`DUPLICATE` guard. A fresh read here makes the guard apply to every entry point.

***

**Reply in the thread** by `tmathura`, 2026-12-26T07:54:22Z, https://github.com/tmathura/antigravity-plugin-cc/pull/111#discussion_r5059522344

Fixed. Point 8 now runs `gh issue view <issue number> --json state,stateReason` itself, as its first step, so each way into it has the state. The rule for a step that fails twice covers this read too.
