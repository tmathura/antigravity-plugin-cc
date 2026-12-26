---
kind: "pull"
number: 100
title: "[#51] Ask the owner about scope and open requirements"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T01:14:20Z"
closed_at: "2026-12-26T01:20:01Z"
merged_at: "2026-12-26T01:20:01Z"
merge_commit: "245735632673916de4114fcdc2754ee43f952259"
head: "feature/51-ask-owner-about-scope"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/100"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #100: [#51] Ask the owner about scope and open requirements

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T01:14:20Z, https://github.com/tmathura/antigravity-plugin-cc/pull/100

## Problem

`workflow-auto` answers each question with the recommended choice when no row of its table fits. So it also decides things that only the owner can decide: a requirement that the issue leaves open, work that departs from the issue or the plan, and a review finding whose fix changes the scope. `workflow-manual` and `REFERENCE.md` also said to apply each confirmed finding without asking.

## Change

Workflow text only. Not a release.

- `workflow-manual/SKILL.md`, "When to ask the user": three named cases. An open requirement, drift, and a finding that changes the scope. "Input", Step 1, Step 4 and the docs check of Step 7 use them.
- `REFERENCE.md`, "Checking review findings": a confirmed finding that changes the scope is never applied without the owner's answer, **Apply it** or **Reject it**. A new paragraph says what a requirement or a contract is, and `REVIEW-LOOP.md` uses the same one.
- `workflow-auto/SKILL.md`: one row for each case, "Not done". The hold comment names each open question, with its options and the recommendation. A small choice inside the plan is still made and listed under "To verify".
- `REVIEW-LOOP.md`, `PR-REVIEW-LOOP.md` and `docs/development.md` name the new question. A loop does not end in the round that applied a finding which changes the scope.
- The questions of `/speckit-clarify` are for the owner.

Translated from tmathura/claude-runway PR 161 (`main` at 93b2ab5), read line by line: "When to ask the user" and the steps that point to it, the three rows, "Checking review findings", the end of both review loops, and "Scope change" in `docs/development.md`. The paragraph there on an answer that the owner gave earlier is issue #52.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- Five cases were walked through by hand against the new text. A question of `/speckit-clarify`, a wrong acceptance criterion, and a finding that asks for a new dependency: `workflow-manual` asks, and one row of `workflow-auto` holds the ticket. A small choice inside the plan, and a fix that brings the code back to a contract: the run goes on.
- A `grep` for each place that applies a finding, changes the scope or runs `/speckit-clarify`: none says to go on without asking.
- Not checked: a real hold for one of the three cases: no ticket had one since the change.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: `workflow-manual` defines the three cases under "When to ask the user"; `REFERENCE.md` says that a confirmed finding that changes the scope is never applied without **Apply it** / **Reject it** from the owner; `workflow-auto` gets one row for each case, "Not done", above "Any other choice"; a fix that restores a requirement or a contract stays a normal fix; a small choice inside the plan is made and listed under "To verify".
- From Codex: the walk through the cases also covers a small choice inside the plan and a fix that restores a contract, which must not stop the run. The gate covers the plan review and the PR review too, not only the code review.
- Different: Codex and Copilot change three files. Claude also changes `docs/development.md` ("Scope change", and "`/speckit-clarify` (optional)") and points `REVIEW-LOOP.md` to the one definition of a published contract, so that no text says something else.
- Dropped, from Copilot: only the three rows in `workflow-auto` (simpler). Then `workflow-manual` and `REFERENCE.md` still say to go on without asking.
- Dropped, from Copilot: a test that looks for sentences in the workflow files. It breaks when the text is reworded, and proves no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex: the texts of both review loops name the new question; a change that the ticket cannot do without goes to the owner and is not rejected. Rejected: Codex: two of the three rows can fit at once: both hold the ticket, and the comment names every open question. Codex: five files are more than three: that limit is for a manual run. Codex, Copilot: run `npm test` and not `npm run test:short`: it is the same test run with a shorter report. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 2 rounds, last result Codex needs-attention, Copilot approve, code-review needs-attention, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 1 finding; Copilot approve, 1 finding; code-review needs-attention, 5 findings; docs check approve, 0 findings; 6 fixed, 1 rejected.
- Round 2: Codex needs-attention, 2 findings; Copilot approve, 0 findings; code-review needs-attention, 4 findings; docs check approve, 0 findings; 4 fixed, 0 rejected.
- Rejected: code-review: after a hold in the planning or the coding, the files that are not committed stop the resume again: out of scope: the resume rules were like this before, and issue #42 gives each such state its row

PR review: 1 round. Last review of each online reviewer: Copilot, clean, on 4b7f10f. CodeRabbit: not available (rate limited).
- Round 1: Copilot clean; CodeRabbit not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #51

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T01:14:27Z, https://github.com/tmathura/antigravity-plugin-cc/pull/100#issuecomment-8081040762

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 27 minutes.**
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
> - **Run ID**: `05a9984c-3bde-4c04-a1ec-80b6bf742fac`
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
> Reviewing files that changed from the base of the PR and between 82081c9ca1c80729667f80e863fb62b3419cf6ee and 4b7f10fb72062a462928d553e8a49468e96fe9b4.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 6</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-auto/SKILL.md`
> * `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=100)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `4b7f10fb72062a462928d553e8a49468e96fe9b4`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T01:16:37Z, https://github.com/tmathura/antigravity-plugin-cc/pull/100#pullrequestreview-6511509786

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for the workflow-only changes introducing owner-decision gates.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

This workflow-only PR reserves open requirements and scope changes for the owner, rather than allowing automatic decisions. It does not change plugin runtime code or require a release.

**Changes:**
- Adds owner-decision gates for open requirements, drift, and scope-changing findings.
- Makes automatic runs hold with explicit questions, options, and recommendations.
- Aligns review-loop completion rules and development documentation with those gates.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Documents scope approval and owner-led clarification. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Defines and applies the three owner-decision gates. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Aligns scope questions and loop completion rules. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Requires approval for scope-changing findings and defines contracts. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Incorporates scope decisions into PR review. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Adds three hold cases and explicit decision questions. |
</details>

<sub>Review effort: Balanced</sub>
