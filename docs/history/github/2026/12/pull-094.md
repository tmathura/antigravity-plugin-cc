---
kind: "pull"
number: 94
title: "[#92] Make two timing tests pass on a busy computer"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T22:04:31Z"
closed_at: "2026-12-25T22:09:59Z"
merged_at: "2026-12-25T22:09:59Z"
merge_commit: "e358d781786659a5c76da07ed6bca655166f4099"
head: "bugfix/92-stop-busy-pc-test-failures"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/94"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #94: [#92] Make two timing tests pass on a busy computer

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T22:04:31Z, https://github.com/tmathura/antigravity-plugin-cc/pull/94

## Problem

Two tests failed now and then on a busy Windows PC, with no code change. Both were seen during #41.

- `tests/antigravity.test.mjs`, "a hang is a failed version check, never an old version". Cause: the test uses the real stop, and `taskkill` itself needed more than its limit of 5 seconds. The program then still ran in its run folder, so the folder could not be removed.
- `tests/runtime-session.test.mjs`, "SessionEnd still closes the session and stops a job whose job file cannot be written". Cause: the 1500 ms check measured the whole cleanup, not the retry that it is about. Measured in 60 runs beside the full suite: the retry took 191 to 209 ms each time, and only the time around it grew. What stalled in the one run of 2272 ms is not known. It did not come back.

## Change

Tests only. Not a release.

- The hang test gives the real stop 30 seconds, and the hung program 10 seconds in place of 3, because on a busy PC the program itself can start slowly.
- The second test counts the tries on the job file in place of the time. With the short limit of 200 ms, only one try can come 1 second or more after the first, however slow the computer is. With the 2 seconds of the state, 65 of 130 tries came that late.

## Testing

- Each test: 20 runs in a row on Windows beside the full test suite, 0 failures. The hang test ran 20 more times after its last change, also with 0 failures.
- Broken on purpose, each change alone: other text for the hang, a stop that does nothing, a retry of 2 seconds, no deadline for the job file, and a session that is not closed. Each one made its test fail. This was done before the hang test got its 10 seconds.
- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0 on the last change.
- **Another test failed in 2 of the 8 full test runs of this ticket:** `tests/print-mode.test.mjs:270`, also on the 5 second limit of `taskkill`. This PR does not touch it. The limit is in the plugin code, so it gets its own ticket.
- On systems other than Windows there is no retry, so there the second test does not show the short limit.
- CI runs the tests on Ubuntu and Windows.

## Plan comparison

- All three (Codex, Copilot, Claude) agree on the causes: `taskkill` itself was slower than its limit, and the 1500 ms check measured the whole computer, not the retry. All three change only the two tests, and check the tries on the job file in place of the total time.
- From Codex: measure where the time goes before the change. Done: in 60 runs beside the full test suite, the tries took 191 to 209 ms each time, and only the time around them grew.
- Codex and Copilot replace the real `taskkill` in the first test. Not taken: a limit of 30 s for the test keeps the real stop under test, and `tests/runtime-session.test.mjs` does the same.
- Codex and Copilot use a fake clock and a fake rename error in the second test. Not taken: the folder in the way gives a real error, and the number of late tries needs no clock.
- Plan review: 1 round, last result Codex needs-attention, Copilot approve. Applied: none. Rejected: Codex: a stall of 2 s right after the first try hides a broken limit: very rare, and only for that one run. Codex: a retry of the read of the job file is not checked: a folder at that path gives an error that is not retried, and the first rename starts within 266 ms. Codex: the cause of the 2272 ms run is not proven: true, and the PR says so; the new check does not depend on such a stall. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 2 rounds, last result Codex needs-attention, Copilot approve, code-review no finding, ended because no finding changed a requirement or a contract. Rejected findings:

- Codex: the hung program can need more than 10 seconds to start: never seen, and all 20 runs beside the full suite passed.
- Codex: the second test still needs a real stop within 10 seconds: it is as on `main`, and the slowest stop measured in 60 runs beside the full suite took 1.5 seconds.

PR review: 1 round. Copilot: no finding. CodeRabbit: no finding.

Closes #92

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T22:04:41Z, https://github.com/tmathura/antigravity-plugin-cc/pull/94#issuecomment-8077506278

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>12cc8</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `12cc8`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"12cc8a4bbf97e57b1be03930b5afa71852bc5009","coveredCommitId":"12cc8a4bbf97e57b1be03930b5afa71852bc5009","kind":"reviewed"} -->

The PR only adjusts two timing-sensitive tests and leaves production behavior unchanged. No concrete regression is established, so it is mergeable after normal checks.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

Two timing-sensitive tests now use different checks: the hanging version-check test allows more time for the program and its termination, while the unwritable job-file test counts rename attempts instead of measuring total cleanup time.

**Changes: Timing test updates**

|Layer / File(s)|Summary|
|:---|:---|
|**Hung version-check timeout** <br> `tests/antigravity.test.mjs`|The test timeout changes from 3 to 10 seconds. It supplies a termination deadline 30 seconds ahead and updates the expected timeout message.|
|**Unwritable job-file retry** <br> `tests/runtime-session.test.mjs`|The test records rename attempts and checks that no more than one occurs at least one second after the first. It removes the cleanup-duration assertion and custom termination implementation.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"12cc8a4bbf97e57b1be03930b5afa71852bc5009" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p3","manual":false} -->
**Change:** Other · **Severity of issue fixed:** Low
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title names the main change: two intermittent timing tests are changed so they pass on a busy computer. The PR changes only tests/antigravity.test.mjs and tests/runtime-session.test.mjs, and the o… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title names the main change: two intermittent timing tests are changed so they pass on a busy computer. The PR changes only tests/antigravity.test.mjs and tests/runtime-session.test.mjs, and the objectives describe the same goal (linked issue `#92`). The title is short and specific. It does not name the two tests, but that detail is not required.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=94)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `d90015d5-636d-4e0a-9f43-254ebfed9a8f`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between 6879a4e93b78e3fa6d7b85643491a1e6f41ebc2a and 12cc8a4bbf97e57b1be03930b5afa71852bc5009.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 2</strong></summary>
<dl>
<dd>
<br>

* `tests/antigravity.test.mjs`
* `tests/runtime-session.test.mjs`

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


<!-- [left out: 8100 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `12cc8a4bbf97e57b1be03930b5afa71852bc5009`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T22:06:26Z, https://github.com/tmathura/antigravity-plugin-cc/pull/94#pullrequestreview-6510615857

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

There are no active review issues with the test-only changes to timeout allowances and cleanup retry assertions.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Reduces timing-related failures in two tests on busy Windows computers without changing plugin code or requiring a release.

**Changes:**
- Gives the hung-process test more time for startup and termination.
- Replaces the session-cleanup elapsed-time assertion with retry-attempt checks, retaining stop and cleanup assertions.

| File | Description |
| ---- | ----------- |
| `tests/​runtime-session.test.mjs` | Checks rename attempts instead of total cleanup time. |
| `tests/​antigravity.test.mjs` | Raises the hang timeout to 10 seconds and stop deadline to 30 seconds. |
</details>

<sub>Review effort: Balanced</sub>
