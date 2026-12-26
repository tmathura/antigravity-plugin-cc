---
kind: "pull"
number: 27
title: "[#26] Pause the macOS job in CI"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-23T20:44:33Z"
closed_at: "2026-12-23T20:50:02Z"
merged_at: "2026-12-23T20:50:02Z"
merge_commit: "ec517353d8d3b8388c5b79320bba59f2bb50a5fc"
head: "feature/26-pause-macos-ci-job"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/27"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #27: [#26] Pause the macOS job in CI

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T20:44:33Z, https://github.com/tmathura/antigravity-plugin-cc/pull/27

## Problem
GitHub often gives the job `CI (macos-latest)` no runner. The job then waits about 15 minutes and is cancelled with "The job was not acquired by Runner of type hosted even after multiple attempts". It is a required check on `main`, so it blocks PRs that have no fault (#26).

## Change
- **`.github/workflows/pull-request-ci.yml`:** `macos-latest` is out of the matrix. CI runs on Ubuntu and Windows.
- **Ruleset on `main`:** `CI (macos-latest)` leaves the required checks when this PR is ready to merge. The other rules stay. The owner approved this.
- **Texts that said CI runs on macOS:** the constitution (2.0.0 to 2.0.1), `README.md`, `docs/development.md`, and the workflow files `REFERENCE.md` and `workflow-manual/SKILL.md`.
- **`docs/development.md`, step 10:** says how to turn the job on again, in the order that does not block other PRs. Two old lines about ticket #3 and "the three CI jobs" are gone, because they are no longer true.

The plugin still has to work on macOS (constitution, Principle V), and its code and tests for macOS stay. The spec folders and bug notes of merged tickets are history and stay as they are. No file under `plugins/antigravity/` changes, so this is not a release. The constitution goes up as PATCH, because no principle is added, removed or changes meaning.

## Testing
On Windows: `npm ci --include=dev`, `npm run build`, `npm test` (810 passed, 62 skipped, 0 failed), `npm run check-version` and `claude plugin validate .` all ended with exit 0. CI on this PR runs `CI (ubuntu-latest)` and `CI (windows-latest)`, and no macOS job.

Not checked: macOS. From this change on, a defect that shows only on macOS is not found by CI.

## Plan comparison
There is no plan comparison. The owner gave the steps for this small change directly, so no blind plans were written.

## Review rounds
Review round (`code-review`, Codex, Copilot): 2 rounds, last result Codex `approve`, Copilot `approve`, `code-review` no findings (round 1; round 2 had no new change to review). Rejected findings:
- Copilot: the constitution change must raise the version to 3.0.0: the sentence states which systems CI runs on today and is not a rule. The same change in copilot-plugin-cc was a PATCH.

PR review: 1 round. Copilot: no open issues. CodeRabbit: no comments.

Closes #26

***

**Comment** by `coderabbitai[bot]`, 2026-12-23T20:44:41Z, https://github.com/tmathura/antigravity-plugin-cc/pull/27#issuecomment-8008188995

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-normal-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Moderate</strong> · up to <code>a46cf</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **🟡 Moderate** · up to `a46cf`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"a46cf21779ea86dd8177fdb92b0190b32807b694","coveredCommitId":"a46cf21779ea86dd8177fdb92b0190b32807b694","kind":"reviewed"} -->

The change pauses macOS CI while retaining Ubuntu and Windows checks and documenting restoration. No concrete defect is established, but macOS-only regressions will no longer be checked automatically. The CI-configuration policy therefore sets merge risk to moderate.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The CI matrix now runs on Ubuntu and Windows. The development guide describes how to re-enable the macOS job. Related workflow references, the constitution, and the README reflect the paused macOS job.

**Changes: macOS CI pause**

|Layer / File(s)|Summary|
|:---|:---|
|**Pause macOS CI and update guidance** <br> `.github/workflows/pull-request-ci.yml`, `docs/development.md`, `.claude/skills/workflow-common/REFERENCE.md`, `.claude/skills/workflow-manual/SKILL.md`, `.specify/memory/constitution.md`, `README.md`|The workflow matrix removes `macos-latest`. The development guide documents the required checks and the sequence for re-enabling macOS CI. The other references describe Ubuntu and Windows CI and note that macOS CI is paused.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"a46cf21779ea86dd8177fdb92b0190b32807b694" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p2","manual":false} -->
**Change:** Other · **Severity of issue fixed:** Medium
<!-- change_assessment_end -->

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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#26`] Pause the macOS job in CI" states the main change. The PR removes macos-latest from the CI matrix, and the linked issue `#26` asks for the same change. The title is short, specific, and… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Coding requirements of `#26` are met at the reviewed head a46cf21.<br><br>- Matrix: `.github/workflows/pull-request-ci.yml` sets `os: [ubuntu-latest, windows-latest]`. The job name `CI (${{ matrix.os }})` yie… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Every changed file maps to a `#26` requirement. The workflow matrix, `docs/development.md` step 10, the constitution, `README.md`, `REFERENCE.md`, and `workflow-manual/SKILL.md` all carry CI-platform te… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#26`] Pause the macOS job in CI" states the main change. The PR removes macos-latest from the CI matrix, and the linked issue `#26` asks for the same change. The title is short, specific, and matches the changeset, so it is a pass.

</dd>
</dl>
</details>

<details>
<summary><strong>Full details: Linked Issues check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

Coding requirements of `#26` are met at the reviewed head a46cf21.

- Matrix: `.github/workflows/pull-request-ci.yml` sets `os: [ubuntu-latest, windows-latest]`. The job name `CI (${{ matrix.os }})` yields `CI (ubuntu-latest)` and `CI (windows-latest)` only. This meets the first acceptance criterion.
- Re-enable instructions: `docs/development.md`, step 10, adds an ordered procedure (PR adds macOS to the matrix and corrects the docs; merge; wait for a passing `CI (macos-latest)` run on `main`; then add the required check). This meets the fourth acceptance criterion and the requirement to avoid blocking other PRs.
- Documentation: the diff updates the CI-platform text in `docs/development.md` and the constitution (Principle VI, version 2.0.1). The summaries also report updates in `README.md`, `.claude/skills/workflow-common/REFERENCE.md`, and `.claude/skills/workflow-manual/SKILL.md`. These match the third acceptance criterion. I did not read those files directly.
- Spec folders, bug notes, and macOS code and tests are not changed, per the summaries.

Not verified: the ruleset on `main` (second acceptance criterion). The ruleset is GitHub configuration outside the repository, so no repository evidence confirms it. The ruleset step is non-coding and does not change this coding verdict.

</dd>
</dl>
</details>

<details>
<summary><strong>Full details: Out of Scope Changes check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

Every changed file maps to a `#26` requirement. The workflow matrix, `docs/development.md` step 10, the constitution, `README.md`, `REFERENCE.md`, and `workflow-manual/SKILL.md` all carry CI-platform text that `#26` asks to correct. The constitution version bump is a governance judgment about the amendment level. It is part of the constitution change that `#26` requires, not unrelated work. The Copilot finding about MAJOR versus PATCH is a versioning question and does not show scope drift. No change under `plugins/antigravity/` or to merged-ticket spec folders was reported. No unrelated changes were found.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=27)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `bfb6a461-db9c-49b7-9b36-bbab19953d3c`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between b5ced7657d2caf91f070ee49ffa50d55d31831f6 and a46cf21779ea86dd8177fdb92b0190b32807b694.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 6</strong></summary>
<dl>
<dd>
<br>

* `.claude/skills/workflow-common/REFERENCE.md`
* `.claude/skills/workflow-manual/SKILL.md`
* `.github/workflows/pull-request-ci.yml`
* `.specify/memory/constitution.md`
* `README.md`
* `docs/development.md`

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


<!-- [left out: 10952 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `a46cf21779ea86dd8177fdb92b0190b32807b694`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-23T20:46:28Z, https://github.com/tmathura/antigravity-plugin-cc/pull/27#pullrequestreview-6486724281

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are recorded for the macOS CI pause and accompanying documentation updates.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Pauses macOS CI to avoid runner availability blocking PRs, while retaining macOS support for the plugin.

**Changes:**
- Limits CI to Ubuntu and Windows.
- Aligns current documentation and workflow guidance with the reduced matrix.
- Documents how to restore macOS CI without blocking other PRs.

| File | Description |
| ---- | ----------- |
| `README.md` | Explains the macOS CI pause. |
| `docs/​development.md` | Updates required-check guidance and restoration steps. |
| `.specify/​memory/​constitution.md` | Updates CI coverage and bumps the patch version. |
| `.github/​workflows/​pull-request-ci.yml` | Removes macOS from the matrix. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Updates merge-readiness checks. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Aligns required-check documentation with the matrix. |
</details>

<sub>Review effort: Balanced</sub>
