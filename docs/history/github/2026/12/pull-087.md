---
kind: "pull"
number: 87
title: "[#85] Do not count a CodeRabbit thread reply as a review in the poll"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T17:31:52Z"
closed_at: "2026-12-25T17:37:33Z"
merged_at: "2026-12-25T17:37:33Z"
merge_commit: "b48e1b6b9cccbeeee54e0ffe1a5ec1e7b5c4e428"
head: "bugfix/85-ignore-coderabbit-thread-reply"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/87"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #87: [#85] Do not count a CodeRabbit thread reply as a review in the poll

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T17:31:52Z, https://github.com/tmathura/antigravity-plugin-cc/pull/87

## Problem

`poll-reviews.mjs` waits until the online reviewers have reviewed the head of a PR. It took each CodeRabbit review on the head as done. But GitHub also makes such a review, with an empty body, when CodeRabbit only replies in a thread.

In PR #84 the poll said `all reviewers done after 1 check(s)` for a head that CodeRabbit had not reviewed, because it was rate limited. The real review came later and had two findings.

## Change

Workflow files only, so this is not a release.

- `poll-reviews.mjs`: a CodeRabbit review counts only when its body has text. A clean review with no review object still ends the wait through the status or the check run, as before.
- `reviewers/coderabbit.md` and the header of the script say so.

On PRs #78 to #84, each real CodeRabbit review had a body of more than 3000 characters, and each thread reply had an empty one.

## Testing

Run locally on Windows, all with exit code 0: `npm ci --include=dev`, `npm run build`, `npm run test:short` (no failure; the same tests as `npm test`), `npm run check-version`, `claude plugin validate .`. CI runs `npm test`: 946 tests on Windows (884 pass, 62 skipped) and 940 on Ubuntu (918 pass, 22 skipped), 0 failures.

Six new tests: an empty body, only spaces, a null body, a real review (also next to an empty one), a review of another commit, and the order of events of PR #84. Five of them fail on the old code. The sixth, the real review, passes on both. No existing test changed.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: a CodeRabbit review with no text does not count as a review of the head. The review text is in the answer that the poll reads already, so there is no new GitHub call. The status and the check run still end the wait for a clean review. The header and `reviewers/coderabbit.md` say so.
- From Codex: a test with the order seen in PR #84 (a limited check run and an empty review, then the real review).
- Claude adds tests for a body with only spaces and for a null body.
- Sister repo: copilot-plugin-cc at `27a1915` has the same condition and no fix yet (tmathura/copilot-plugin-cc#280 is open), so there is nothing to translate.
- Plan review: 1 round, approve from Codex and needs-attention from Copilot. Applied: name the version of the sister repo that was read (Copilot). loop ended: no finding changed a requirement or a contract

## Review rounds

Review round (`code-review`, Codex, Copilot): 1 round, last result approve from all three. Rejected findings: none.

PR review: 1 round. Copilot: no finding. CodeRabbit: not available (rate limited). The owner decided on 2026-12-25 to skip it for this session when it is out of reviews.

Closes #85

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T17:31:58Z, https://github.com/tmathura/antigravity-plugin-cc/pull/87#issuecomment-8072357823

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 32 minutes.**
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
> - **Run ID**: `ab742d0d-9d52-4c3b-a4e9-df4877f9bf24`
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
> Reviewing files that changed from the base of the PR and between d2670d57f7e21a3487dba4266b5d8e78a2cb15e4 and 3ea89ed58efcaf2e8e3baef3fa09630c21ad739e.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 3</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-common/poll-reviews.mjs`
> * `.claude/skills/workflow-common/reviewers/coderabbit.md`
> * `tests/poll-reviews.test.mjs`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=87)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `3ea89ed58efcaf2e8e3baef3fa09630c21ad739e`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T17:33:27Z, https://github.com/tmathura/antigravity-plugin-cc/pull/87#pullrequestreview-6509404035

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for the CodeRabbit review-wait fix.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Fixes #85 by preventing CodeRabbit thread replies from prematurely ending the workflow’s review wait.

**Changes:**
- Requires non-whitespace text for a CodeRabbit review to count; preserves status and check-run completion paths.
- Adds six regression tests covering empty bodies, real reviews, commit matching, and the PR #84 sequence.
- Documents the updated completion rule.

| File | Description |
| ---- | ----------- |
| `tests/​poll-reviews.test.mjs` | Adds regression coverage for review completion. |
| `.claude/​skills/​workflow-common/​reviewers/​coderabbit.md` | Clarifies that textless reviews do not count. |
| `.claude/​skills/​workflow-common/​poll-reviews.mjs` | Filters textless CodeRabbit reviews and updates the header. |
</details>

<sub>Review effort: Balanced</sub>
