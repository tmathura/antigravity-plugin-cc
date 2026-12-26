---
kind: "pull"
number: 83
title: "[#82] Stop a state lock test from failing on a slow computer"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T14:26:01Z"
closed_at: "2026-12-25T15:02:20Z"
merged_at: "2026-12-25T15:02:20Z"
merge_commit: "58b2e7afae076b874f4f62fef6e862a31e03148b"
head: "bugfix/82-stop-state-lock-test-failures"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/83"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #83: [#82] Stop a state lock test from failing on a slow computer

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T14:26:01Z, https://github.com/tmathura/antigravity-plugin-cc/pull/83

## Problem

CI on `main` failed for `abf3b5e` on `windows-latest` ([run 51797107748](https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51797107748), attempt 1). The rerun passed.

`Timed out after 200 ms waiting for the state lock ... Process 999999 has ended; retry.`

The "released" case in `tests/state.test.mjs` expects that `updateState` gets the lock at its second try, but it had only 200 ms of real time for that. On a slow computer the second try comes too late.

## Change

One line: the "released" case now has 20 seconds, as another test in the file has. The call still ends as soon as the lock is free. The "taken by a live reclaimer" case keeps its 200 ms, because its timeout must end the call.

This changes an existing test, which is what the issue asks for. No plugin file changes, so this is not a release.

copilot-plugin-cc has the same test problem open as #277. No code was taken from there.

## Testing

Proof with temporary copies of the test, with a mocked clock and no delay:

| Copy | "released" case |
| --- | --- |
| old limit, the clock jumps 1 second after the first try | fails with the error of the CI run |
| new limit, the same jump | passes |
| new limit, the lock never gets free | fails after the limit |

Run locally on Windows, all with exit code 0: `npm ci --include=dev`, `npm run build`, `npm run test:short` (943 tests pass; the same tests as `npm test`), `npm run check-version`, `claude plugin validate .`. CI runs `npm test` on Ubuntu and Windows.

## Plan comparison

- All three (Codex, Copilot, Claude) agree on the cause and on the change: 20000 ms for a call that expects success, and 200 ms stays for the "taken by a live reclaimer" case.
- Claude adds a proof with temporary copies of the test: it fails with the old limit on a slow computer, passes with the new one, and still fails when the lock stays.
- Plan review: 2 rounds, last result approve from Codex; needs-attention from Copilot with only a repeat of a rejected finding. Round 1: Applied: only one of the three tests can fail on a slow computer, so the other two stay as they are (Codex); the proof uses a mocked clock and no delay (Codex); each principle has its own line (Copilot). Rejected: Codex, Copilot: run `npm test` and not `npm run test:short`: both run the same tests.

## Review rounds

Review round (`code-review`, Codex, Copilot): 1 round, last result approve from all three, with no finding.

PR review: 1 round. Copilot: no finding. CodeRabbit: no finding.

Closes #82

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T14:26:07Z, https://github.com/tmathura/antigravity-plugin-cc/pull/83#issuecomment-8068661489

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/risk-v1/1-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/risk-v1/1.svg" width="300" alt="Minimal merge risk · Level 1 of 5"></picture>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `52e64`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"52e64905241f3bacf0ba21cfa99c8bf3142face6","coveredCommitId":"52e64905241f3bacf0ba21cfa99c8bf3142face6","kind":"reviewed"} -->

The change gives the released-lock test more time to succeed while preserving the timeout for a lock that remains held. Production behavior is unchanged, and no merge-blocking risk is established.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The stale-reclaimer test now allows 20,000 ms for the released-lock case. The case where a live reclaimer keeps the lock retains its 200 ms timeout.

**Changes: State lock test**

|Layer / File(s)|Summary|
|:---|:---|
|**Released-lock timeout** <br> `tests/state.test.mjs`|The released-lock case uses a 20,000 ms timeout. The live-reclaimer case keeps its 200 ms timeout.|

<!-- change_assessment_start -->
**Estimated code review effort:** 1 (Trivial) | ~4 minutes

<!-- change_assessment_commit:"52e64905241f3bacf0ba21cfa99c8bf3142face6" -->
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#82`] Stop a state lock test from failing on a slow computer" matches the change. The PR raises the lock timeout in the "released" case of tests/state.test.mjs from 200 ms to 20,000 ms. Thi… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | [`#82`] The whole-PR diff (abf3b5e to 52e6490) changes one line in tests/state.test.mjs: `lockTimeoutMs: 200` becomes `lockTimeoutMs: settles ? 20000 : 200`. This matches the issue requirement to give t… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | The whole-PR diff touches only tests/state.test.mjs, one line in the stale-reclaimer test. No file under plugins/antigravity/ changes, which matches the issue exclusion. The change directly implements… |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#82`] Stop a state lock test from failing on a slow computer" matches the change. The PR raises the lock timeout in the "released" case of tests/state.test.mjs from 200 ms to 20,000 ms. This addresses the intermittent Windows CI failure. The title names the affected test and the timing cause. It omits the detail that the "taken by a live reclaimer" case keeps its 200 ms timeout, which is acceptable for a title.

</dd>
</dl>
</details>

<details>
<summary><strong>Full details: Linked Issues check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

[`#82`] The whole-PR diff (abf3b5e to 52e6490) changes one line in tests/state.test.mjs: `lockTimeoutMs: 200` becomes `lockTimeoutMs: settles ? 20000 : 200`. This matches the issue requirement to give the "released" case 20000 ms and keep 200 ms for the "taken by a live reclaimer" case. The mapping depends on the `settles` flag in the test table. The raw summary and the issue both indicate that the released case has settles set and the live reclaimer case does not. I did not read the table rows directly, so that mapping rests on the summary and issue text. The change adds no sleep or retry. The lock code and the other short-limit tests are unchanged, as the issue requires. The fail-when-not-freed behavior is supported by the author's mocked-clock copies, not by a new in-repo test. Build and test command results are author-reported and were not re-run here.

</dd>
</dl>
</details>

<details>
<summary><strong>Full details: Out of Scope Changes check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The whole-PR diff touches only tests/state.test.mjs, one line in the stale-reclaimer test. No file under plugins/antigravity/ changes, which matches the issue exclusion. The change directly implements `#82`. No unrelated changes are present.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=83)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `c2e1a289-01f4-425b-b8f9-ed7c6f323faf`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between abf3b5e0a5aa1e94b328368d563895c21f50ef83 and 52e64905241f3bacf0ba21cfa99c8bf3142face6.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 1</strong></summary>
<dl>
<dd>
<br>

* `tests/state.test.mjs`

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


<!-- [left out: 6544 characters of encoded text] -->

<!-- internal state end -->

***

**Comment** by `tmathura`, 2026-12-25T15:00:10Z, https://github.com/tmathura/antigravity-plugin-cc/pull/83#issuecomment-8069332208

@coderabbitai review

***

**Review (COMMENTED, on commit `52e64905241f3bacf0ba21cfa99c8bf3142face6`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T14:27:27Z, https://github.com/tmathura/antigravity-plugin-cc/pull/83#pullrequestreview-6508405746

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

There are no active review issues for the test-only lock-release timeout adjustment.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Addresses #82 by giving a state-lock test more time to succeed on slow machines, without changing plugin behavior.

**Changes:**
- Raises the “released” case’s timeout from 200 ms to 20 seconds.
- Keeps the “taken by a live reclaimer” case at 200 ms.

| File | Description |
| ---- | ----------- |
| `tests/​state.test.mjs` | Increases the timeout only for the lock-release case that expects successful acquisition. |
</details>

<sub>Review effort: Balanced</sub>
