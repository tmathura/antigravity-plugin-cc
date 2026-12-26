---
kind: "pull"
number: 109
title: "[#49] Allow a needed refactor and reuse code first"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-26T06:30:38Z"
closed_at: "2026-12-26T06:35:28Z"
merged_at: "2026-12-26T06:35:28Z"
merge_commit: "fbc44770e52065c34cee024b0f8f1bffb3af1d26"
head: "feature/49-needed-refactor-reuse-first"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/109"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds","State"]
version_set: null
release_runs: []
---

# PR #109: [#49] Allow a needed refactor and reuse code first

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-26T06:30:38Z, https://github.com/tmathura/antigravity-plugin-cc/pull/109

## Problem

- `workflow-manual` said "Make one change per ticket. Do not change things nobody asked for." A reviewer could reject a refactor that the change needs as out of scope.
- No rule asked to look for existing code before new code is written. `docs/conventions.md` said that helpers stay private to their module, so a second module had to copy one.

## Change

Workflow and docs text only. Not a release. Two rules:

- **Use the code that is there.** Code that is in the repo already is used before new code is written, and is not copied. The exception is code that mirrors upstream codex-plugin-cc: it keeps the module boundaries of upstream, also when that means a copy. A copy that is on `main` already and that the change does not need is out of scope.
- **A change may hold the refactor that it needs.** Each existing caller keeps its behaviour. The plan, the spec or the bug notes name the refactor, with its callers and its reason. Any other refactor is its own ticket.

Where they are:

- The constitution holds both, in Principle II and in "Development workflow". Version 2.2.0 to 2.3.0 (MINOR, new rules).
- `docs/conventions.md` and `docs/development.md` give them in short. A helper is private until a second module of this repo needs it. Then it is exported and used.
- `workflow-manual`, Step 4: when the need shows only in the work, it is added to the planning text first. That is no drift. Once a bug fix has started, `fix.md` names it after the fix.
- `REFERENCE.md` and `REVIEW-LOOP.md`: a needed refactor for a review finding is no change of the scope, but the loop then runs one more round, because no reviewer has seen it.
- `workflow-auto` lists each such refactor under "To verify".

Translated from tmathura/claude-runway PR 175 (merge commit 93b2ab5): `constitution.md`, `docs/conventions.md`, `workflow-manual/SKILL.md` and `workflow-auto/SKILL.md`, read line by line. Not taken: its test that looks for sentences in the workflow files. New here: the upstream exception, the rule on private helpers, the text in `docs/development.md`, `REFERENCE.md` and `REVIEW-LOOP.md`, and the places for a plan-mode plan and a started bug fix.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. `test:short` runs the tests of `npm test`.
- Text only, so these cases were walked through by hand:
  - A private helper that a second module needs is exported and used. One that upstream has twice stays twice.
  - An old copy that the change does not touch stays. A clean-up that nobody needs is its own ticket.
  - A need that shows only in the work goes into the planning text (the `## Plan comparison` of the issue for a plan-mode plan; `fix.md` once a bug fix has started). No question is asked, and `workflow-auto` does not hold the ticket.
  - A review finding that asks for a refactor is a normal fix when the change needs it. Otherwise it gets its own ticket.
- Not checked: a real ticket with such a refactor.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: the constitution holds the two rules and goes up by a MINOR version; `docs/conventions.md` ("Code"), `docs/development.md` ("Ticket workflow") and `workflow-manual` Step 4 give them in short, each with the upstream exception; a needed refactor is named in the planning text with its callers and its reason, also when the need shows only during the work; `workflow-auto` lists it under "To verify".
- From Codex: the search for existing code starts in the planning, not only in the coding.
- Dropped, from Copilot: tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour. The constitution goes from 2.2.0 to 2.3.0, not from 2.1.0, because #48 runs first.
- Plan review: 1 round, last result Codex needs-attention, Copilot approve. Applied from Codex: `docs/development.md` gives both rules and the upstream exception, not only the point on the plan; a review finding that needs such a refactor does not go to the owner. Rejected: Codex: five files are more than three: that limit is for a manual run. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 2 rounds, last result Codex needs-attention, Copilot approve, code-review needs-attention, docs check approve, ended because no finding changed a requirement or a contract.
- Round 1: Codex needs-attention, 2 findings; Copilot needs-attention, 1 finding; code-review needs-attention, 3 findings; docs check approve, 0 findings; 4 fixed, 1 rejected.
- Round 2: Codex needs-attention, 1 finding; Copilot approve, 0 findings; code-review needs-attention, 1 finding; docs check approve, 0 findings; 2 fixed, 0 rejected.
- Rejected: Copilot: the upstream exception must name Principle I and not Principle II: wrong: Principle II holds the rule on existing code with this exception, and points to Principle I itself

PR review: 1 round. Last review of each online reviewer: Copilot, commented, on c2bcd63; CodeRabbit: not available (rate limited).
- Round 1 (head c2bcd63): Copilot 0 findings; CodeRabbit: not available (rate limited); 0 fixed, 0 rejected.

## State
Nothing is left open.

Closes #49

Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>

***

**Comment** by `coderabbitai[bot]`, 2026-12-26T06:30:44Z, https://github.com/tmathura/antigravity-plugin-cc/pull/109#issuecomment-8086624777

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 18 minutes.**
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
> - **Run ID**: `ac591a7e-f163-4eaa-975f-669e4d4fde6b`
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
> Reviewing files that changed from the base of the PR and between 79f4bb4989584869f6794b15b09679db3e4bd934 and c2bcd63a7a864cefbc9727c23bcf868f2ec389e1.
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
> * `.claude/skills/workflow-common/REVIEW-LOOP.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=109)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `c2bcd63a7a864cefbc9727c23bcf868f2ec389e1`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-26T06:32:32Z, https://github.com/tmathura/antigravity-plugin-cc/pull/109#pullrequestreview-6512871931

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are identified for the documentation and workflow-guidance changes.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Updates the plugin’s development rules to require reuse of existing code and permit refactors needed by a feature or fix. Changes are documentation and workflow guidance only; no runtime changes or release.

**Changes:**
- Requires reuse while preserving upstream module boundaries.
- Allows necessary refactors when documented and existing callers retain their behaviour.
- Adds review and verification requirements for those refactors.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Adds reuse and refactor guidance to planning. |
| `docs/​conventions.md` | Allows shared helpers and summarizes both rules. |
| `.specify/​memory/​constitution.md` | Establishes the rules and bumps to 2.3.0. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Defines how to record refactors discovered during implementation. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Requires another review round after a needed refactor. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Treats needed refactors as in-scope review fixes. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Lists needed refactors under “To verify.” |
</details>

<sub>Review effort: Balanced</sub>
