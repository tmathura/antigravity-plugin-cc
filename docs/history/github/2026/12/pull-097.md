---
kind: "pull"
number: 97
title: "[#45] Read every review thread and Copilot body finding"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T23:18:55Z"
closed_at: "2026-12-25T23:24:21Z"
merged_at: "2026-12-25T23:24:21Z"
merge_commit: "5cac1ff8744c5e14c31c3e49f55658aee5d525f6"
head: "feature/45-read-every-review-finding"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/97"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #97: [#45] Read every review thread and Copilot body finding

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T23:18:55Z, https://github.com/tmathura/antigravity-plugin-cc/pull/97

## Problem

- The PR review loop read the first 100 threads and did not check the total. On a PR with more threads, the newest ones were not read. It read the last 20 reviews, and only the first 30 comments of the PR.
- The file of the Copilot reviewer named only the "previously missed" list as findings in a review body. A body can also hold a defect under "Needs a closer look", or an "open issues" list.

## Change

Workflow text only. Not a release. Translated from claude-runway (`main` at e4c91fc): `PR-REVIEW-LOOP.md` step 3 and "Read its review" in `reviewers/copilot-github.md`. The translated parts were read line by line. copilot-plugin-cc#185 is open and has no code.

- `PR-REVIEW-LOOP.md`, step 3: the query reads the last 100 reviews and threads, and up to 100 comments of each thread, with `totalCount` and the cursor of the next page. When a list is longer, the loop reads the other pages before it handles any finding. The call for the bot comments reads all pages. Each command saves its output to a file, and the file is read in parts, because `gh` prints one long line and a tool call cuts a long output (31,209 characters on PR #89).
- `reviewers/copilot-github.md`: a list of what is a finding in a Copilot review body, and what is not. Added here: an item of a "resolved since last review" list is no finding, because the reviews of this repo have such lists.

## Testing

- The query, taken from the changed file, was run on PR 17: each `totalCount` equals the number of entries read. It was also run on PRs 12, 78 and 89 before the edit.
- The saved output of PR #89 was read in parts with `fold` and `sed`: a part of 25 lines has 23,876 characters. A failed `gh` call ends with exit 1.
- With pages of 3 threads on PR 17, the paging gave 3, 3 and 1 threads: all 7.
- The headings come from the 51 Copilot reviews of this repo. All 8 "Needs a closer look" texts there only ask a person to look, so the rule for a defect in that place has no real example yet.
- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0. The tests check only the sections and the paths in the reviewer file, not the new rules.
- Not checked: a PR with more than 100 threads. This repo has none.

## Plan comparison

- All three (Codex, Copilot, Claude) agree: read the last 100 threads with `totalCount` and page backward for the rest, use the same rule for the reviews, the comments of a thread and the bot comments, and put the list of findings in a Copilot body in the reviewer's file.
- From Codex and Copilot: page the reviews and the bot comments too, not only the threads.
- Claude adds an item of a "resolved since last review" list to what is no finding, because the real reviews of this repo have such lists.
- Copilot adds tests that look for the words in the two files. Not taken: such a test only repeats the text. The query and the paging were run on real PRs instead.
- Plan review: 1 round, last result Codex needs-attention, Copilot approve. Applied: read every page before step 4, not only before the end of the loop (Codex). Rejected: Codex: say what happens when a page fails to load: a failed `gh` command shows its error, and the rule asks for as many entries as `totalCount` says. Codex: try the rule with a made-up "Needs a closer look" defect: it is a rule for a reader, and the ticket gives its words. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 5 rounds, last result: all approve. Rejected findings: Copilot: a thread with more than 100 comments needs its own query: a rare case; the longest thread seen on four PRs of this repo has 3 comments.
PR review: 1 round. Copilot: no finding. CodeRabbit: 1 finding, rejected: `fold` can split a multibyte character: a rare case that hides no finding, and the saved file keeps the raw output.

Closes #45

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T23:19:04Z, https://github.com/tmathura/antigravity-plugin-cc/pull/97#issuecomment-8078863842

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-low-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Low</strong> · up to <code>4614d</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **🔵 Low** · up to `4614d`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"4614d696cec73298e1b907e76b11d13ebb1f8e04","coveredCommitId":"4614d696cec73298e1b907e76b11d13ebb1f8e04","kind":"reviewed"} -->

The documentation improves complete review collection and finding classification. Reading saved output in chunks retains a minor, unverified risk of splitting multibyte text, suitable for bounded owner follow-up rather than blocking merge.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The PR review workflow now paginates review data and issue comments, saves command output for chunked inspection, and defines which Copilot review-body items count as findings.

**Changes: PR review workflow**

|Layer / File(s)|Summary|
|:---|:---|
|**Retrieve complete review data** <br> `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`|The workflow requests up to 100 reviews and threads, includes counts and cursors, and paginates issue comments. It saves command outputs separately, reads them in chunks, and fetches additional pages before checking findings.|
|**Classify Copilot review findings** <br> `.claude/skills/workflow-common/reviewers/copilot-github.md`|The guidance includes specified defects and open-issue items as findings. It excludes summary-table mentions, requests to inspect a change, and resolved-since-last-review items. It counts a body item with a thread once and retains the clean-review criterion.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"4614d696cec73298e1b907e76b11d13ebb1f8e04" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p2","manual":false} -->
**Change:** Other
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#45`] Read every review thread and Copilot body finding" matches the main change. The PR updates the review loop docs to read up to 100 reviews and threads, check totalCount, and page throu… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#45`] Read every review thread and Copilot body finding" matches the main change. The PR updates the review loop docs to read up to 100 reviews and threads, check totalCount, and page through results. It also defines which Copilot review-body content counts as a finding. The linked issue `#45` asks for the same behavior, so the title names the primary change and the issue it addresses.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=97)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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



<!-- internal state start -->


<!-- [left out: 8572 characters of encoded text] -->

<!-- internal state end -->

***

**Comment** by `tmathura`, 2026-12-25T23:22:57Z, https://github.com/tmathura/antigravity-plugin-cc/pull/97#issuecomment-8078935111

CodeRabbit's finding in the review body (`PR-REVIEW-LOOP.md`, line 47, keep multibyte characters whole): rejected as a rare case. `fold -s` breaks at spaces, and only a run of 1000 bytes without a space can be cut inside a character. Then one character at the end of a line looks broken. The text around it is still readable, so no finding is lost, and the saved file keeps the raw output.

***

**Review (COMMENTED, on commit `4614d696cec73298e1b907e76b11d13ebb1f8e04`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T23:20:40Z, https://github.com/tmathura/antigravity-plugin-cc/pull/97#pullrequestreview-6510931909

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are identified for these workflow-documentation changes.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Updates the PR review workflow for #45 to read complete review data and recognize findings in Copilot review bodies. Workflow text only; no plugin or release changes.

**Changes:**
- Requires pagination of reviews, threads, and comments before handling findings.
- Documents saving output and reading it in chunks to avoid truncation.
- Clarifies which Copilot body items count as findings.

| File | Description |
| ---- | ----------- |
| `.claude/​skills/​workflow-common/​reviewers/​copilot-github.md` | Defines body findings, exclusions, and thread/body deduplication. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Requires complete pagination and chunked reading of saved output. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `4614d696cec73298e1b907e76b11d13ebb1f8e04`)** by `coderabbitai[bot]`, 2026-12-25T23:22:32Z, https://github.com/tmathura/antigravity-plugin-cc/pull/97#pullrequestreview-6510939814

<!-- coderabbit-ai-generated:v1 -->

<!-- actionable-findings-layout:v1 -->

## Review comments

#### Inline Comments

<dl><dd>

<details>
<summary>&nbsp;&nbsp;<sub><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/compact-v1/additional-comments-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/compact-v1/additional-comments.svg" /><img width="136" height="16" alt="Additional comments" src="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/compact-v1/additional-comments.svg" /></picture></sub> · 1</summary>

<dl><dd>

<ol>
<li><div><code>.claude/skills/workflow-common/PR-REVIEW-LOOP.md</code>, lines <code>47</code> · <strong>Functional Correctness</strong> · <strong>Minor</strong> · <strong>Low value</strong></div>
<div>⚠️ <strong>Unverified finding</strong>
A recheck supported this concern, but it is not stated as a verified finding. It is shown as a likely risk, not as a verified issue.</div>
<div><strong>Keep multibyte characters whole when the saved output is read in parts.</strong></div>
<!-- cr-comment:v1:9568990effc45ed17adb94d5 --></li>
</ol>

</dd></dl>

</details>

</dd></dl>

<h6>
<details>
<summary><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/info.svg" width="12" height="12" align="absmiddle" alt=""></picture> Review info</summary>
<dl>
<dd>
<br>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/cog.svg" width="16" height="16" align="absmiddle" alt=""></picture> Run configuration</summary>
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
- **Run ID**: `2c13a543-7b45-4aa8-ae31-6778dbd1e13e`

</dd>
</dl>
</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between 9368bb5bcf10099618a92a1c93ebbaef9d9931f1 and 4614d696cec73298e1b907e76b11d13ebb1f8e04.

</dd>
</dl>
</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 2</summary>
<dl>
<dd>
<br>

* `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`
* `.claude/skills/workflow-common/reviewers/copilot-github.md`

</dd>
</dl>
</details>

**Included review availability:** This review used your included allowance. Your plan provides up to 1 included review per hour; 0 remain after this review.

</dd>
</dl>
</details>
</h6>

<!-- This is an auto-generated comment by CodeRabbit for review status -->

<!-- coderabbit-review-publication v1 publication=12334fc7-544b-4ba5-a355-d6bb716735f2 attempt=03478365-dd70-4a14-9e30-3768786fb150 batch=1/1 -->
