---
kind: "pull"
number: 88
title: "[#86] Skip a rate-limited CodeRabbit in the PR review loop"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T18:08:39Z"
closed_at: "2026-12-25T18:15:33Z"
merged_at: "2026-12-25T18:15:33Z"
merge_commit: "b673f83937db74b536fda405621dd40f71fe352a"
head: "feature/86-skip-rate-limited-coderabbit"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/88"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #88: [#86] Skip a rate-limited CodeRabbit in the PR review loop

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T18:08:39Z, https://github.com/tmathura/antigravity-plugin-cc/pull/88

## Problem

When CodeRabbit is out of reviews, the PR review loop waited until the limit ended. The plan gives one included review per hour, and each push to a PR needs one. On PR #84 the run waited 20 minutes for the first head and 48 minutes for the second one.

## Change

Workflow files only, so this is not a release. The rule comes from tmathura/claude-runway, commit `0e2970c`, and its `reviewers/coderabbit.md` and `PR-REVIEW-LOOP.md` as they are now. They were read line by line and translated.

- **The loop reads CodeRabbit's check run before it waits.** A limited CodeRabbit is skipped for that head, as long as Copilot (GitHub) is available for it. The PR body says `CodeRabbit: not available (rate limited)`. A new head starts with CodeRabbit again.
- **Without Copilot there is no skip.** The loop then waits for the limit, once for each head, so an online reviewer still reads each head.
- **A limit that shows only later** is looked for before a timeout counts.
- **New option `--no-coderabbit`** for `poll-reviews.mjs`: wait for Copilot only. It does not read what only CodeRabbit's rule uses. A dropped Copilot request is still reported. Next to `--no-copilot` it is a bad argument.
- **Step 9 accepts the check `CodeRabbit` as `skipping`** when the PR body names CodeRabbit as not available for the head.

More than 3 files change, because the issue asks for the same rule in each place that has it.

## Testing

Run locally on Windows, all with exit code 0: `npm ci --include=dev`, `npm run build`, `npm run test:short` (no failure; the same tests as `npm test`), `npm run check-version`, `claude plugin validate .`. CI runs `npm test` on Ubuntu and Windows.

- 9 new tests. Five of the tests for the poll fail on the old code. The three for refused arguments pass there too, because the old code refuses any unknown option. No existing test changed.
- The command that reads the check run was tried on real PRs. It tells the limited head of PR #87 from the reviewed heads of PRs #80 to #84.
- The wait without Copilot was not tried for real.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: translate the change of claude-runway (commit `0e2970c`). The poll gets `--no-coderabbit`, refuses it next to `--no-copilot`, and does not read what only CodeRabbit's rule uses. The workflow reads CodeRabbit's check run on the head before the poll, skips a limited one while Copilot reviews the head, and names it in the PR body. Without Copilot, it waits for the limit.
- All three also keep the decision in the workflow and not in the poll, because the run has to write and take back the record in the PR body.
- From Codex: `--no-coderabbit` stays on the poll after Copilot is asked again, next to `--requested-at`.
- Plan review: 1 round, approve from Copilot and needs-attention from Codex. Applied, all from Codex: wait only when the limit still holds, counted from the check run; a CodeRabbit that the owner marked unavailable stays so; a poll that times out with only a limited CodeRabbit pending goes on to the reviews; the timeout row of `workflow-auto` checks for a limit first; a test for a dropped re-trigger with both flags. loop ended: no finding changed a requirement or a contract

## Review rounds

Review round (`code-review`, Codex, Copilot): 2 rounds, last result approve from `code-review` and Copilot, needs-attention from Codex (its finding is rejected), ended because no finding changed a requirement or a contract. Round 1 fixed: a limit is looked for again after a second timeout (Codex); Step 9 accepts the skipped check (code-review). Rejected findings:

- code-review: a limit can go unseen because only the check run is read: on the PRs 78 to 87 CodeRabbit used only the check run and never a commit status, and the words match on the limited head of PR 87.
- Codex: a resume on the same head can repeat the wait for the limit: rare, and it costs one more bounded wait.

PR review: 1 round. Copilot: no finding. CodeRabbit: no finding.

Closes #86

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T18:08:48Z, https://github.com/tmathura/antigravity-plugin-cc/pull/88#issuecomment-8073069165

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>87d48</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `87d48`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"87d486da91e980200bc0e77bd91a5bf0e9f3f8cf","coveredCommitId":"87d486da91e980200bc0e77bd91a5bf0e9f3f8cf","kind":"reviewed"} -->

The poller can skip rate-limited CodeRabbit while retaining Copilot completion and dropped-request checks. The supplied changes establish no concrete merge-blocking defect, although the fallback waiting path lacks real-run validation.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The review loop can skip a rate-limited CodeRabbit when Copilot is available for the current head. The poller adds a `--no-coderabbit` option. Reviewer instructions define how the loop records skips, handles timeouts, and waits when Copilot is unavailable.

**Changes: PR Review Flow**

|Layer / File(s)|Summary|
|:---|:---|
|**Add CodeRabbit skip support to the poller** <br> `.claude/skills/workflow-common/poll-reviews.mjs`, `tests/poll-reviews.test.mjs`|The poller accepts `--no-coderabbit` and rejects it when used with `--no-copilot`. When CodeRabbit is skipped, the poller omits CodeRabbit-specific reads and completion checks while retaining Copilot checks. Tests cover argument parsing, polling outcomes, and dropped requests.|
|**Define rate-limit decisions in the review loop** <br> `.claude/skills/workflow-common/reviewers/*`, `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`, `.claude/skills/workflow-common/REFERENCE.md`, `.claude/skills/workflow-auto/SKILL.md`, `.claude/skills/workflow-manual/pr-and-merge.md`, `tests/reviewers.test.mjs`|Reviewer instructions check CodeRabbit’s check run and direct the loop to skip it when Copilot is available, or wait for the limit when Copilot is unavailable. The loop updates timeout and retry handling. Readiness instructions accept a skipped CodeRabbit check when the PR body records its unavailability. Tests check the related instructions.|

<!-- change_assessment_start -->


**Estimated code review effort:** 3 (Moderate) | ~20 minutes

<!-- change_assessment_commit:"87d486da91e980200bc0e77bd91a5bf0e9f3f8cf" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p2","manual":false} -->
**Change:** Feature · **Severity of issue fixed:** Medium
<!-- change_assessment_end -->

### Sequence Diagram(s)

```mermaid
sequenceDiagram
  ReviewLoop->>CodeRabbitInstructions: Read the CodeRabbit check run
  CodeRabbitInstructions->>PRBody: Record CodeRabbit unavailable when limited and Copilot is available
  ReviewLoop->>PollReviews: Poll with --no-coderabbit
  PollReviews->>Copilot: Check review completion
```

</dd>
</dl>
</details>

<!-- walkthrough_end -->
<!-- pre_merge_checks_walkthrough_start -->

<details>
<summary><strong>Pre-merge checks: <sup><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-counter-passed-14-v2.svg" width="14" height="14" align="middle" alt="Passed" title="Passed"></picture></sup> 4</strong></summary>
<dl>
<dd>
<br>

| Check | Explanation |
| :- | :- |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#86`] Skip a rate-limited CodeRabbit in the PR review loop" names the primary change. The changeset adds a --no-coderabbit option to poll-reviews.mjs, and updates the reviewer docs and work… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#86`] Skip a rate-limited CodeRabbit in the PR review loop" names the primary change. The changeset adds a --no-coderabbit option to poll-reviews.mjs, and updates the reviewer docs and workflow guidance so a rate-limited CodeRabbit is skipped when Copilot can review the same PR head. The title is specific, short, and matches the linked issue `#86` objective.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=88)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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



<!-- recent_review_start -->

<h6>
<details>
<summary><strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/info.svg" width="12" height="12" align="absmiddle" alt=""></picture> Recent review info</strong></summary>
<dl>
<dd>
<br>

<!-- review_info_content -->
<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog.svg" width="16" height="16" align="absmiddle" alt=""></picture> Run configuration</strong></summary>
<dl>
<dd>
<br>

- **Source mode**: Auto
- **Repository**: Unavailable
- **Branch**: Unavailable
- **File**: No configuration file from this repository applied
- **Commit**: Unavailable
- **Layers**: Organization UI
- **Review profile**: CHILL
- **Plan**: Advanced
- **Run ID**: `19e5b07f-55de-43e6-bb7c-d04726a3c9ec`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between b48e1b6b9cccbeeee54e0ffe1a5ec1e7b5c4e428 and 87d486da91e980200bc0e77bd91a5bf0e9f3f8cf.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 9</strong></summary>
<dl>
<dd>
<br>

* `.claude/skills/workflow-auto/SKILL.md`
* `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`
* `.claude/skills/workflow-common/REFERENCE.md`
* `.claude/skills/workflow-common/poll-reviews.mjs`
* `.claude/skills/workflow-common/reviewers/coderabbit.md`
* `.claude/skills/workflow-common/reviewers/copilot-github.md`
* `.claude/skills/workflow-manual/pr-and-merge.md`
* `tests/poll-reviews.test.mjs`
* `tests/reviewers.test.mjs`

</dd>
</dl>
</details>

**Included review availability:** This review used your included allowance. Your plan provides up to 1 included review per hour; 0 remain after this review.

</dd>
</dl>
</details>
</h6>

<!-- recent_review_end -->


<!-- internal state start -->


<!-- [left out: 15196 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `87d486da91e980200bc0e77bd91a5bf0e9f3f8cf`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T18:10:48Z, https://github.com/tmathura/antigravity-plugin-cc/pull/88#pullrequestreview-6509576399

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues block the Copilot-only polling and CodeRabbit fallback changes.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Addresses #86 by allowing the PR review workflow to skip rate-limited CodeRabbit when Copilot reviews the current head. Plugin behavior is unchanged.

**Changes:**
- Adds `--no-coderabbit` for Copilot-only polling, preserving dropped-request detection.
- Aligns skip records, fallback waits, timeout handling, and merge checks.
- Adds tests for polling behavior and workflow consistency.

| File | Description |
| ---- | ----------- |
| `tests/​reviewers.test.mjs` | Checks agreement across workflow texts. |
| `tests/​poll-reviews.test.mjs` | Covers flags, selective reads, and dropped requests. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Accepts a documented skipped CodeRabbit check. |
| `.claude/​skills/​workflow-common/​reviewers/​copilot-github.md` | Handles fallback when Copilot becomes unavailable. |
| `.claude/​skills/​workflow-common/​reviewers/​coderabbit.md` | Defines rate-limit detection, skipping, and fallback waits. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Updates CodeRabbit’s availability rule. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Rechecks rate limits before counting timeouts. |
| `.claude/​skills/​workflow-common/​poll-reviews.mjs` | Adds Copilot-only polling. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Aligns unattended timeout handling. |
</details>

<sub>Review effort: Balanced</sub>
