---
kind: "pull"
number: 104
title: "[#48] State each spec fact in one file"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T03:48:09Z"
closed_at: "2026-12-26T03:52:14Z"
merged_at: "2026-12-26T03:52:14Z"
merge_commit: "5af84a8bfaaf81d862f1cba7ed3e69eec9a9c841"
head: "feature/48-state-spec-facts-once"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/104"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #104: [#48] State each spec fact in one file

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T03:48:09Z, https://github.com/tmathura/antigravity-plugin-cc/pull/104

## Problem

When a decision changed, the constitution and `docs/development.md` asked to copy it into up to seven files of the spec folder. Each copy could go stale, and the reviews then found the copies one at a time. The rule "Each fact lives in one file" held only for the docs, and no rule kept operating steps out of a spec.

## Change

Workflow and docs text only. Not a release.

- `.specify/memory/constitution.md`, "Implementation-to-Spec Consistency", version 2.1.0 to 2.2.0 (MINOR, a principle grows): each fact is stated in one file of the spec folder, and the other files link to it or give its id. The dated record is not a copy. A copy that a `/speckit-*` skill needs is allowed and changes with its source. The steps to operate the plugin are in `docs/operations.md`.
- `docs/conventions.md` and `docs/development.md` link to the rule. The sweep of "Keeping the spec current" changes the fact in one file, and replaces each copy with a link.
- `workflow-manual/SKILL.md`, Step 7: the docs check compares with the whole spec folder. It reports a repeated fact, a copy with an old value and an operating step, each with the file where it belongs.
- The spec folders of merged features do not change.

Translated from tmathura/claude-runway PR 173 (merge commit c424a4d): the constitution, `docs/conventions.md`, `docs/development.md` and `workflow-manual/SKILL.md`, read line by line. Its test of the text was read too and is not taken. New here: the sweep also looks for text that follows from the old decision in other words, and leaves out the generated review page.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- Walked through by hand: a changed count that stands in three files, a dated entry with the old value, a field limit in a task with the right and with the old value, and an operating step in `quickstart.md`. The new text decides each of them.
- A `grep` for "carried through", "Carry the change" and "every file that repeats" finds nothing: no text still asks for copies.
- Not checked: a real spec-flow ticket with the new rule: none ran since the change.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the constitution says that each fact of a spec is stated in one file and that the others link to it or give its id, with the dated record and a copy that a skill needs as the two exceptions; operating steps are in `docs/operations.md`; the version goes from 2.1.0 to 2.2.0; the sweep replaces a copy with a link; the docs check of Step 7 compares with the whole spec folder and names both cases; merged spec folders do not change.
- From Codex: the docs check also reports an allowed copy that still has an old value, and says which file it must follow. The setup and test commands in `quickstart.md` that prove the feature are no operating steps.
- Different: Codex starts from the longer text of copilot-plugin-cc, Claude and Copilot from the short one of claude-runway. Taken: the short one, with the points above.
- Dropped, from Copilot: a test that looks for the words of the docs check. It breaks when the text is reworded, and proves no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied: Codex: an old value in any copy is a finding, not only in an allowed one, and `docs/development.md` links to the rule. Copilot: the rule is about each fact, with the four kinds as examples. Rejected: Codex, Copilot: run `npm test` and not `npm run test:short`: it is the same test run with a shorter report. Copilot: name #35 as a condition: it is merged. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 2 rounds, last result Codex needs-attention, Copilot needs-attention, code-review approve, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review needs-attention, 1 finding; docs check approve, 0 findings; 2 fixed, 0 rejected.
- Round 2: Codex needs-attention, 1 finding; Copilot needs-attention, 1 finding; code-review approve, 1 finding; docs check approve, 0 findings; 2 fixed, 1 rejected.
- Rejected: code-review: the docs check can report a fact that the generated review page repeats: wrong: the same point says that the skip sentence for the generated page holds for this check

PR review: 1 round. Last review of each online reviewer: Copilot, commented, on 726a748. CodeRabbit: not available (rate limited).
- Round 1 (head 726a748): Copilot 0 findings; CodeRabbit: not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #48

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T03:48:18Z, https://github.com/tmathura/antigravity-plugin-cc/pull/104#issuecomment-8083841117

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 23 minutes.**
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
> - **Run ID**: `f92dcb09-0824-4e78-b48b-58c73df9e06f`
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
> Reviewing files that changed from the base of the PR and between 484346a085a60d508910c2c82cd7c00ab0f0c2a9 and 726a7485acd1e4a6e6fa02b4f4406a7978364b56.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 4</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-manual/SKILL.md`
> * `.specify/memory/constitution.md`
> * `docs/conventions.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=104)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `726a7485acd1e4a6e6fa02b4f4406a7978364b56`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T03:49:53Z, https://github.com/tmathura/antigravity-plugin-cc/pull/104#pullrequestreview-6512193843

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are identified for the documentation and workflow-rule updates.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Updates spec-writing and review rules for #48 so facts have one authoritative location and plugin operating steps stay in `docs/operations.md`. Workflow and documentation only; no release.

**Changes:**
- Defines single-source spec facts, preserving dated records and required skill copies.
- Changes maintenance sweeps to replace duplicate facts with links.
- Extends docs checks to flag duplicates, stale copies, and misplaced operating steps.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Updates the spec-maintenance sweep and links the governing rule. |
| `docs/​conventions.md` | Links spec-writing rules and identifies the home for operating steps. |
| `.specify/​memory/​constitution.md` | Defines the rules and raises the constitution version to 2.2.0. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Expands whole-spec checks while excluding generated review pages. |
</details>

<sub>Review effort: Balanced</sub>
