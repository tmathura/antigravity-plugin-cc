---
kind: "pull"
number: 115
title: "[#60] Let workflow-auto start from a new task text"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T10:49:17Z"
closed_at: "2026-12-26T10:55:08Z"
merged_at: "2026-12-26T10:55:08Z"
merge_commit: "2002825b03fdcff77a76f2be483d4d7a8c98f89c"
head: "feature/60-start-from-new-task-text"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/115"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #115: [#60] Let workflow-auto start from a new task text

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T10:49:17Z, https://github.com/tmathura/antigravity-plugin-cc/pull/115

## Problem

`/workflow-auto` takes only an issue number or nothing. For a new idea, the owner first had to write the issue, or run Step 1 of `/workflow-manual`.

## Change

Workflow and docs text only: `.claude/skills/workflow-auto/SKILL.md` and `docs/development.md`. Not a release.

- New form of the command: `/workflow-auto new [--ask-merge] <task text>`. It plans the task, creates its issue and goes on as a one-ticket run. The other forms stay as they are.
- `new` with no text stops before anything is done, and shows the form.
- The text after `new` is the task. The text after an issue number stays the owner's instructions for that ticket. `--ask-merge` in or after the text stops the run, as it does for instructions.
- The text is checked for secrets before the report is written. All start checks, also that of the local reviewers, end before an issue is made.
- The run approves its own plan and draft, and lists both under "To verify". It does not plan again after the issue exists.
- When the answer of GitHub is lost, the run looks for the issue by its title, its Problem section and its time. It takes it only when there is exactly one. The draft and the number of create calls are saved before each call.
- A new task stops at its start when a planning folder of a stopped one is still in the main checkout.
- A stop before the issue exists posts nothing. The task text and the questions go under "Not done". The owner starts `new` again with the answers in the text, and they count as decisions.
- When GitHub has the issue but its set-up failed, the text says how the owner goes on with it.

**Translated** from tmathura/claude-runway, commit 7da6b56c23ccf7e363fb1f350efb8f01ede875a7 (PR 179 there), and read line by line: `workflow-auto/SKILL.md` and `docs/development.md`.

Different from there:

- No `--ask-band`: that flag is only of that repo.
- `new` must be the first word. There it can stand after the flags.
- The run also looks for the issue after the second failed try to create it, and compares only the Problem section, because later steps change the body.
- This repo has no test of the workflow text, so the new rows of that test are not translated.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- Walked through by hand: `new` with a text, with `--ask-merge` before, in and after the text, and with no text; a text that leaves a requirement open; a reviewer that is not ready; a summary just after the issue was made; a lost answer of GitHub; a text with a secret. The text decides each of them.
- Not checked: a real run with `new`, because it would make and merge a real ticket.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: `new <task text>` is a one-ticket run that uses Step 1 of `workflow-manual`; `new` with no text stops first; the login and the local reviewers are checked before an issue is made; both approvals go under "To verify"; a stop before the issue exists goes under "Not done" and posts nothing; `--ask-merge` keeps its meaning.
- Different: Codex puts `--ask-merge` after the text. Taken: right after `new`, and a flag in or after the text stops the run, as for the instructions of #52, so that a task text can never change how the run merges.
- Different: Copilot plans always in Claude plan mode. Taken: the mode that the table picks, because a task can change the plugin.
- Dropped, from Copilot: a test file that looks for sentences in the skill text. It would only repeat the text.
- Plan review: 1 round, Codex needs-attention, Copilot approve, last round: https://github.com/tmathura/antigravity-plugin-cc/issues/60#issuecomment-8090049790. loop ended: no finding changed a requirement or a contract

## Review rounds
Plan review: 1 round.

Review round (`code-review`, Codex, Copilot): 3 rounds, last result Codex needs-attention, Copilot approve, code-review needs-attention, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 3 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 3 findings; docs check approve, 0 findings; 4 fixed, 0 rejected.
- Round 2: Codex needs-attention, 3 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 2 findings; docs check approve, 0 findings; 3 fixed, 3 rejected.
- Round 3: Codex needs-attention, 2 findings; Copilot approve, 0 findings; code-review needs-attention, 2 findings; docs check approve, 0 findings; 3 fixed, 1 rejected.
- Rejected: Codex: the look for the issue sees only open issues, and none can also mean that GitHub is late: rare case: the owner would have to close the new issue in the seconds before the look, or the call would have to fail here and still run there
- Rejected: Codex: the look compares only the title and the Problem section, so it can take another issue: rare case: the owner would have to file an issue with the same title and the same Problem text while the run plans
- Rejected: code-review: the answers in the text of a new run count only in that run: by design: the answers go into the plan and the issue, and the planning is not done again
- Rejected: Codex: the look for the issue can read another repo than the one that got it: rare case: it needs GH_REPO set to another repo of the same owner, and then every gh call of the workflow reads the wrong repo

PR review: 1 round. Last review of each online reviewer: Copilot, no open issue, on 6a82e2d; CodeRabbit, not available (rate limited), on 6a82e2d.
- Round 1 (head 6a82e2d): Copilot 0 findings. CodeRabbit: not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #60

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T10:49:23Z, https://github.com/tmathura/antigravity-plugin-cc/pull/115#issuecomment-8091158028

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 22 minutes.**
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
> - **Run ID**: `348c524b-4c4c-4014-9967-6fae69baadec`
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
> Reviewing files that changed from the base of the PR and between 06d35eb9af1bab213e42df47aa080a164cd7d452 and 6a82e2de7ece89f84a8c013bf6b80631d23a1915.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 2</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-auto/SKILL.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=115)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `6a82e2de7ece89f84a8c013bf6b80631d23a1915`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T10:51:51Z, https://github.com/tmathura/antigravity-plugin-cc/pull/115#pullrequestreview-6513963409

<!-- ccr-overview-v2 -->

### 🔵 Needs a closer look

The autonomous creation flow needs an end-to-end runtime check to verify recovery after compaction or a lost GitHub response without creating duplicate issues or continuing with incorrect run state.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Adds `/workflow-auto new [--ask-merge] <task text>` so a new idea can be planned, filed, and processed as one ticket without creating an issue first. Changes are limited to workflow instructions and documentation; no plugin release is involved.

**Changes:**
- Defines argument handling, prerequisite checks, and automatic plan and draft approvals.
- Adds issue-creation recovery and reporting for interrupted runs.
- Documents the new command alongside existing forms.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Documents the new-task command and behavior. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Defines new-task planning, issue creation, recovery, and reporting. |
</details>

<sub>Review effort: Balanced</sub>
