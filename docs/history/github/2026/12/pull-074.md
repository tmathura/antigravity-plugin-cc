---
kind: "pull"
number: 74
title: "[#32] Split the release record rules out of RELEASE.md"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-24T20:42:41Z"
closed_at: "2026-12-24T20:46:37Z"
merged_at: "2026-12-24T20:46:37Z"
merge_commit: "fba069c8b0ae5d4785fe0e6c6f0254e63556f2ce"
head: "feature/32-load-release-record-only"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/74"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #74: [#32] Split the release record rules out of RELEASE.md

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-24T20:42:41Z, https://github.com/tmathura/antigravity-plugin-cc/pull/74

## Problem

`workflow-auto` read all of `RELEASE.md` (29,399 bytes) at its start and after each summary. At its start it needs only the rules on the release record, Setup step 1 and the CI step. `RELEASE.md` also told about an old PR of the sister repo.

## Change

A new file, `.claude/skills/workflow-common/RELEASE-RECORD.md`, holds the parts that the start needs. `RELEASE.md` points to them, and is read only for a release run or for the changelog entry of a release ticket.

Moved parts:

- "Record"
- Setup step 1, with "Table as proof"
- step 14 of the release run (the CI run on the merge commit)

No release rule was changed or removed. These texts are not word for word the same:

- "Table as proof" now has the comment query that was in "Table", and names the step ids (0, 1, 2, 3, 3b, 3b2, 3c, 3d, 4 to 14, F1 to F5). Without them, the check at the start would still need `RELEASE.md`. "Steps" now says to keep that list in step.
- Pointers between the two files name the file.
- The sentence about PR #24 of the sister repo is gone.

These files now point to the new file: `REFERENCE.md`, `workflow-auto`, `workflow-manual` Step 9, `docs/development.md`, and the after-compaction hook with its test. The hook also says that a checkout with no `RELEASE-RECORD.md` has the parts in `RELEASE.md`.

| Loaded at the start | Before | After |
| --- | --- | --- |
| `workflow-auto` (`REFERENCE.md`, both skill files, `REVIEW-LOOP.md`, the release file) | 100,492 bytes | 80,411 bytes |

Not a release: no file under `plugins/antigravity/` changes.

## Testing

On Windows, on `main` at `75e041e` plus this change:

- `npm run test:short`: pass (the same tests as `npm test`).
- `npm run build`, `npm run check-version`, `claude plugin validate .`: pass.
- A word comparison of the old `RELEASE.md` with the two new files: only reworded pointers and the removed sentence are missing.

Before #62 was merged, the full test run failed here in one SessionEnd test, and it failed the same way on `main`. The #62 fix is in this branch, and the full run now passes.

Not tested: a new `workflow-auto` session with the split files. CI runs the tests on Linux and Windows.

## Plan comparison

- Planned blind: Codex and Copilot. Both gave a plan.
- All three agree on: a new file `RELEASE-RECORD.md` next to `RELEASE.md`, a pointer in `RELEASE.md` where each part was, and the same callers to change. Not `REFERENCE.md`, because each manual start would then load the parts too.
- Different: Copilot moves the text word for word and does not mention the pointers that cross the split. Codex moves the comment query of "Table" too, and names the step ids in "Table as proof". Without that, the check at the start still needs `RELEASE.md`.
- Taken from Codex: the query and the step ids in `RELEASE-RECORD.md`; a sentence for an older checkout that has no `RELEASE-RECORD.md`. Claude puts it only in the after-compaction hook: an older checkout also has the older `REFERENCE.md`, which names `RELEASE.md`.
- Plan review (Codex and Copilot): 1 round, 5 findings, all confirmed and applied, none rejected. "Result" and the section map of `workflow-auto` also get new pointers. The checks also trace the recovery of a table that was not posted, a table with a missing step, and a query that fails twice. `npm test` runs, and the PR lists the moved parts.

loop ended: no finding changed a requirement or a contract

## Review rounds

Review round (`code-review`, Codex, Copilot): 1 round, last result `code-review` no findings, Codex needs-attention, Copilot approve, ended because no finding changed a requirement or a contract. Rejected findings: Codex: the release-record gate of `workflow-auto` can lose its rules in an older worktree: such a checkout also has the older `REFERENCE.md`, which names `RELEASE.md`, and no branch from before the split is open.
PR review: 1 round, no findings (Copilot: approval recommended; CodeRabbit: no actionable comments).

Closes #32

***

**Comment** by `coderabbitai[bot]`, 2026-12-24T20:42:50Z, https://github.com/tmathura/antigravity-plugin-cc/pull/74#issuecomment-8045800782

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>ece0f</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `ece0f`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"ece0fa10420de153e4939efa1aead9abda6ad217","coveredCommitId":"ece0fa10420de153e4939efa1aead9abda6ad217","kind":"reviewed"} -->

The change separates release-record guidance from the full release procedure and updates the relevant references. No concrete defect or merge-blocking risk is established; the remaining validation limitation is that a fresh automatic-workflow session has not been tested.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The release record, Setup step 1, and CI step 14 procedures move from `RELEASE.md` to `RELEASE-RECORD.md`. Workflow instructions, references, development documentation, and hook tests are updated to point to the new file.

**Changes: Release record instructions split**

|Layer / File(s)|Summary|
|:---|:---|
|**Move release record rules** <br> `.claude/skills/workflow-common/RELEASE-RECORD.md`, `.claude/skills/workflow-common/RELEASE.md`|The new file documents release records, Setup step 1, and step 14. `RELEASE.md` points to it for those procedures and retains the remaining release-run instructions.|
|**Update workflow references** <br> `.claude/settings.json`, `.claude/skills/workflow-auto/SKILL.md`, `.claude/skills/workflow-common/REFERENCE.md`, `.claude/skills/workflow-manual/pr-and-merge.md`, `docs/development.md`, `tests/shared-settings.test.mjs`|Workflow instructions and supporting references point to `RELEASE-RECORD.md`. The compact-hook instructions specify a `RELEASE.md` fallback when the new file is absent, and test expectations are updated.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"ece0fa10420de153e4939efa1aead9abda6ad217" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p3","manual":false} -->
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#32`] Split the release record rules out of RELEASE.md" matches the main change. The PR moves the Record rules, Setup step 1 (including Table as proof), and release-run step 14 out of RELEA… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#32`] Split the release record rules out of RELEASE.md" matches the main change. The PR moves the Record rules, Setup step 1 (including Table as proof), and release-run step 14 out of RELEASE.md into a new workflow-common/RELEASE-RECORD.md, and updates pointers in the referencing files. The issue number prefix matches the linked issue `#32`.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=74)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `21e932cf-50bd-4b34-bb91-3ea131991616`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between 75e041e95e09743d89b3f542b3df84e4f6e418cc and ece0fa10420de153e4939efa1aead9abda6ad217.

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 8</strong></summary>
<dl>
<dd>
<br>

* `.claude/settings.json`
* `.claude/skills/workflow-auto/SKILL.md`
* `.claude/skills/workflow-common/REFERENCE.md`
* `.claude/skills/workflow-common/RELEASE-RECORD.md`
* `.claude/skills/workflow-common/RELEASE.md`
* `.claude/skills/workflow-manual/pr-and-merge.md`
* `docs/development.md`
* `tests/shared-settings.test.mjs`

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


<!-- [left out: 12784 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `ece0fa10420de153e4939efa1aead9abda6ad217`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-24T20:44:34Z, https://github.com/tmathura/antigravity-plugin-cc/pull/74#pullrequestreview-6500919915

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for the release-documentation split and related workflow updates.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Splits release-record rules from the full release guide, reducing `workflow-auto` startup context without changing plugin behavior.

**Changes:**
- Moves record, table-proof, and CI rules into `RELEASE-RECORD.md`.
- Updates workflow references to load the full guide only when needed.
- Updates the compaction hook and its test, including an older-checkout fallback.

| File | Description |
| ---- | ----------- |
| `tests/​shared-settings.test.mjs` | Checks the revised compaction hook text. |
| `docs/​development.md` | Updates release documentation pointers. |
| `.claude/​skills/​workflow-manual/​pr-and-merge.md` | Updates release-related reading instructions. |
| `.claude/​skills/​workflow-common/​RELEASE.md` | Replaces extracted sections with pointers. |
| `.claude/​skills/​workflow-common/​RELEASE-RECORD.md` | Holds record, table-proof, and CI rules. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Updates the reading index and release references. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Loads the smaller guide at startup. |
| `.claude/​settings.json` | Updates compaction reads and adds the fallback. |
</details>

<sub>Review effort: Balanced</sub>
