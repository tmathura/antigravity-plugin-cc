---
kind: "pull"
number: 107
title: "[#52] Take the owner's instructions in workflow-auto"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T05:18:32Z"
closed_at: "2026-12-26T05:24:28Z"
merged_at: "2026-12-26T05:24:28Z"
merge_commit: "f372b6e590d4666bf8ba554552a9938f76dd8022"
head: "feature/52-owner-instructions-in-workflow-auto"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/107"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #107: [#52] Take the owner's instructions in workflow-auto

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T05:18:32Z, https://github.com/tmathura/antigravity-plugin-cc/pull/107

## Problem

- The owner could steer one ticket under `workflow-auto` only by editing the issue. There was no way to say "take the simpler option" for one run, and nothing kept such a wish for a resume or a backlog run.
- An answer that the owner gave in a `decision:` comment counted only until the next hold. When a ticket was held again for something else, the run asked the first question a second time.

## Change

Workflow and docs text only. Not a release.

- `workflow-auto`, "Input": `/workflow-auto <n> [--ask-merge] <text>`. The text is the owner's instructions for that ticket. The run stops at once on a text with no number, a text that is only a number, a text that starts with a dash, and `--ask-merge` in or after the text.
- `workflow-auto`, new section "Instructions of the owner": what an instruction wins over, and what it never changes (the constitution, the login check, the checks for secrets, the readiness checks, the release rules, an existing test, the questions of `--ask-merge`, a hold). It is stored in one comment on the issue, `workflow-auto: instructions`, and read before each ticket from all pages, only from the owner's login. A comment `workflow-auto: drop instructions` ends the older ones. The first line of the plan comparison names the comments that the plan follows, so that a later or an edited one is seen. The owner then decides: go on with the present plan, or plan again.
- `workflow-auto`, "Answers of the owner": an answer to the same question with the same facts counts, also after a later hold on another question. Questions about the state of the moment, such as a merge conflict or a failed check, are asked each time.
- `workflow-auto`, "Not done": each question in a hold comment is a numbered line, so that an answer can name it.
- `workflow-manual`: an answer that the owner gave already counts there too, and the stored instructions are followed. An approval to merge or to publish holds only for its commit. A new branch gets another name when a closed PR of the ticket has that name, so that the new PR does not take over the old review records.
- `REFERENCE.md` and `REVIEW-LOOP.md`: the instructions go into each prompt of a fresh reader and into the PR body, and count as part of the issue when a finding is checked.
- `docs/development.md`: the form, in one sentence.

The part on instructions is translated from tmathura/claude-runway PR 177 (merge commit 4544e44): the workflow files and `docs/development.md`, read line by line. Its test of the workflow text was read too and is not taken. New here: the part on answers, the numbered questions, the other branch name, and the `updated_at` and `kept:` in the first line of the comparison.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- The command that reads the comments was run on issues #32 and #62 of this repo: it finds the hold and the `decision:` comment, also with one comment on a page, and prints nothing where there is none.
- Walked through by hand, 15 cases: among them the wrong forms, a comment that cannot be posted, an edited comment, a comment from another login, a resume, two instructions that differ, and an answered question that comes back after another hold.
- Not checked: a real run with instructions. All comments that the command found are by the owner, so another login was not tried with real data.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the form of claude-runway (one comment `workflow-auto: instructions`, only from the owner's login, read from all pages, newer ones win); a text with no number and a flag in the wrong place stop the run; the list of what an instruction never changes; a hold before a branch is made; the instructions go into each prompt of a fresh reader, the PR body, the report and the comparison; an answer to the same question with the same facts counts, also after a later hold; holds on the state of the moment are asked each time; an approval to merge holds only for its commit.
- From both: the prompts of the local reviews of PR fixes get the instructions too. The text on "Drop the instructions" and on a plan that followed old instructions comes from claude-runway.
- Different: Codex lets an answer in the issue text or in the chat count too. Taken for `workflow-manual`, where the owner is in the chat. `workflow-auto` reads only `decision:` comments, because it posts with the owner's account itself.
- Dropped, from Copilot: a change of `workflow-pr` ("PR body" in `REFERENCE.md` holds the rule), and tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from both: a comment that cannot be stored or read holds the ticket, and answers are read from all pages. Applied from Codex: only `--ask-merge` inside the text stops the run, not every flag; an edited instruction comment is seen; a numbered answer belongs to the newest hold before it; issue text counts as an answer only when the owner opened the issue; the page builder gets the instructions too. Rejected: none. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 3 rounds, last result Codex needs-attention, Copilot approve, code-review needs-attention, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 5 findings; Copilot approve, 0 findings; code-review needs-attention, 9 findings; docs check approve, 0 findings; 11 fixed, 1 rejected.
- Round 2: Codex needs-attention, 2 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 5 findings; docs check approve, 0 findings; 6 fixed, 1 rejected.
- Round 3: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review needs-attention, 5 findings; docs check approve, 0 findings; 5 fixed, 0 rejected.
- Rejected: Codex: a numbered answer in an older thread can belong to another hold than the newest one: rare case: a ticket has one hold at a time, and the answer comes after it
- Rejected: Codex, Copilot: workflow-manual takes an answer from the text of an issue that the owner opened, and workflow-auto does not: by design: the plan says so, the owner is there in a manual run, only the owner can edit issues in this repo, and an approval to merge or publish never comes from that text

PR review: 1 round. Last review of each online reviewer: Copilot, commented, on 69e57ff; CodeRabbit: not available (rate limited).
- Round 1 (head 69e57ff): Copilot 1 finding; CodeRabbit: not available (rate limited); 0 fixed, 1 rejected.
- Rejected: Copilot: the output of the command that reads the comments can be cut, and then hides newer comments: rare case: the command prints only the hold, instruction and decision comments of one ticket, a cut needs more than 30,000 characters of them, and the tool says when it cuts an output

## State
Nothing is left open.

Closes #52

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T05:18:38Z, https://github.com/tmathura/antigravity-plugin-cc/pull/107#issuecomment-8085381920

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 4 minutes.**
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
> - **Run ID**: `cec487e4-1dbd-4fe5-90a8-c2cc49576bc1`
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
> Reviewing files that changed from the base of the PR and between 060b1c868fa294f4f702dd0d5cc03fafbfdca61f and 69e57ff22345c9084c2a44ec9fcc0ce6ea3232b6.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 5</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-auto/SKILL.md`
> * `.claude/skills/workflow-common/REFERENCE.md`
> * `.claude/skills/workflow-common/REVIEW-LOOP.md`
> * `.claude/skills/workflow-manual/SKILL.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=107)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `69e57ff22345c9084c2a44ec9fcc0ce6ea3232b6`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T05:23:37Z, https://github.com/tmathura/antigravity-plugin-cc/pull/107#pullrequestreview-6512576711

<!-- ccr-overview-v2 -->

### 🟡 Changes recommended

Paginated query output can be truncated, hiding newer instructions or answers and causing incorrect resume behavior; save results to scratchpad files and read them completely in bounded chunks.

<details open>
<summary><strong>1 open issue</strong></summary>

- <picture><source media="(prefers-color-scheme: dark)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-dark.svg"><source media="(prefers-color-scheme: light)" srcset="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.svg"><img src="https://github.githubassets.com/static/images/icons/copilot-code-review/medium-v2-light.png" alt="Medium severity" width="62" height="18" align="texttop"></picture> [Paginated query output can truncate and hide newer history](https://github.com/tmathura/antigravity-plugin-cc/pull/107#discussion_r5058987447) · New
</details>

<details>
<summary><strong>What changed in this PR</strong></summary>

Extends the ticket workflows to preserve owner instructions and reuse prior answers across resumes, without changing plugin runtime code.

**Changes:**
- Stores ticket-specific instructions and passes them to planners and reviewers.
- Reuses applicable answers while renewing state-dependent approvals.
- Handles changed instructions and avoids reusing closed-PR branch names.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Documents the instruction-bearing command form. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Applies stored instructions and prior answers; avoids branch reuse. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Includes owner instructions in review prompts. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Carries instructions into shared prompts and PR records. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Defines instruction storage, plan reconciliation, reusable answers, and numbered holds. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `69e57ff22345c9084c2a44ec9fcc0ce6ea3232b6`)** by `tmathura`, 2026-12-26T05:24:08Z, https://github.com/tmathura/antigravity-plugin-cc/pull/107#pullrequestreview-6512578823

_(empty)_

***

**Review thread on `.claude/skills/workflow-auto/SKILL.md` line 80 (resolved)** by `copilot-pull-request-reviewer`, 2026-12-26T05:23:37Z, https://github.com/tmathura/antigravity-plugin-cc/pull/107#discussion_r5058987447

`--paginate` retrieves every page, but this command sends the entire result through the tool output, which can be truncated on tickets with lengthy hold/decision histories. A successful exit can therefore hide newer instructions, drop markers or answers, causing a resume to follow stale instructions or repeat answered questions. Save each query to a scratchpad file and read it completely in bounded chunks before using it, including the PR queries below; `PR-REVIEW-LOOP.md:45–52` already handles this exact output limitation.

***

**Reply in the thread** by `tmathura`, 2026-12-26T05:24:08Z, https://github.com/tmathura/antigravity-plugin-cc/pull/107#discussion_r5058989095

Rejected as a rare case. The `--jq` filter prints only the comments that start with `workflow-auto: ` or `decision:`, for one ticket. A cut needs more than 30,000 characters of them, and the tool says when it cuts an output, so nothing is hidden without notice. The query in `PR-REVIEW-LOOP.md` is different: it prints every review and thread of a PR as one long line.
