---
kind: "pull"
number: 61
title: "[#28] End a review loop when no finding changes a contract"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-23T23:03:14Z"
closed_at: "2026-12-23T23:07:50Z"
merged_at: "2026-12-23T23:07:50Z"
merge_commit: "19001d01223063aec45b18356a2ae3f97062e3bb"
head: "feature/28-end-review-loop"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/61"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #61: [#28] End a review loop when no finding changes a contract

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T23:03:14Z, https://github.com/tmathura/antigravity-plugin-cc/pull/61

## Problem
A local review loop ended only when every reviewer approved, or when every finding left was rejected before. Each fix gives the reviewers new text, so small findings kept a loop open. Ticket #4 took 18 review rounds, and the plan of #5 took 68. Nothing told the check of findings to reject a rare case.

## Change
Workflow text, one sentence in the after-compaction hook, and one added test. Nothing under `plugins/antigravity/` changes, so this is not a release.

- `REVIEW-LOOP.md`: three end conditions, tested in order. The new third one ends the loop when no finding of the round changes a requirement or a contract. The new section "No requirement or contract change" says when it is not true, who decides, and what the round's record holds (`not applied:`, `reviewed head:`, `loop ended:`). A resume does not open an ended loop again.
- `REFERENCE.md`: a finding on a rare case is rejected with one line of reason. The list of reasons to fix a finding also names the constitution and `CLAUDE.md` with its docs, so that the rule does not overrule them.
- `workflow-manual` asks to end the loop. `workflow-auto` ends it and lists the findings under "To verify". A fix that changes an existing test is asked, or holds the ticket.
- `PR-REVIEW-LOOP.md`: the local round inside a PR round ends by the same rule. The bot reviews and CI must still finish.
- `.claude/settings.json`: after a summary, an end line that counts is the proof that a loop ended.
- The "from round 3 on" rule is gone. No round limit is added or changed.

Source: copilot-plugin-cc PR #214, commit `5563c0106032d90cbbe352abf14ce55f0d4158b9` (`workflow-auto/SKILL.md`, `workflow-manual/SKILL.md`, `workflow-common/PR-REVIEW-LOOP.md`, `REFERENCE.md` and `REVIEW-LOOP.md` under `.claude/skills/`, `docs/development.md`, `tests/collect-rejected.test.mjs`). Claude read the diff line by line, then translated and shortened it.

## Testing
Local, on Windows: `npm ci --include=dev`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass. All 873 tests ran: 811 pass, 62 are skipped, 0 fail.

The tests ran in two parts, `runtime-session.test.mjs` alone and then the rest. In a full `npm test` run, the test "SessionEnd returns within 1.5 s and its cleanup stops three running jobs" often passes its 15 s limit on this computer. The same test fails the same way on a clean copy of `main` (`ec51735`), so this PR does not cause it. It gets its own ticket.

The added test shows that `collect-rejected.mjs` leaves the new record lines out. The rules themselves are a judgement and have no test. CI runs the full suite on Ubuntu and Windows.

## Plan comparison

- **Plans:** Claude, Codex and Copilot. Copilot's first call failed, because it started a tool named `rg`, which a read-only run does not allow. The second call, with a prompt that names the allowed tools, worked.
- **Agree:** the rule is workflow text only, with no script, because it is a judgement. `REVIEW-LOOP.md` holds it once, and the other files point to it. The end lines go in the records that a round already has. All limits stay.
- **Differ:** Codex adds one test that the collector leaves the new record lines out. Copilot adds a new test file that matches the policy text. Claude's first draft had the collector test too.
- **Taken:** the collector test. The test that matches policy text is left out, because it checks wording and no behaviour.
- **Left out from the sister repo's version (copilot-plugin-cc PR #214):** the `head moved:` line and the check for changes in the round commit that no finding explains. This ticket asks for neither.
- **Plan review (Codex, Copilot):** 4 rounds. Copilot approves. Codex's last round left two small wording points, which were applied, and two points that were rejected: "Edit first" after a plan review is a choice of the owner that exists today, and an interrupted build of the review page is a rare case that this ticket does not ask about.

## Review rounds
Review round (`code-review`, Codex, Copilot): 3 rounds, last result: Codex and Copilot needs-attention with every finding rejected, `code-review` two wording points that were fixed; ended because no finding changed a requirement or a contract. Rejected findings:
- Codex: a new Step 7 loop reviews only part of the branch: the range holds every commit since the last reviewed head, earlier rounds reviewed the rest, and main works so today.
- Copilot: a round commit with no `reviewed head:` line must lead to a whole-branch review: such a commit is from before this rule and sits directly on the head that its round reviewed, so the range is right.
- Codex: a round with no commit loses the whole-branch review after HEAD moved: the range then starts at the older round commit, so it still holds the commit that moved HEAD.
- Codex: a skipped bot finding has no record: the bot loop ends only when each finding left was rejected with its reason, so a skipped one keeps the loop open.
- code-review: a resume cannot see that the plan changed after its review: it needs an owner edit and a stopped run before the old end line is removed, which is a rare case.
- Copilot: an interrupted build of the review page blocks a resume: the page step stops with a report and loses nothing, it works so on main, and the ticket does not ask about it.
- Codex: a run that stops between the issue and its branch plans and reviews again: the gap is a few seconds, and a plan that is written again needs its review.
- Copilot: fixes of PR review loop step 5 are not reviewed by step 4 again: step 5 reviews its own fixes until none is left, as on main today, and the ticket does not ask to change that.

PR review: 1 round, clean (Copilot: approval recommended, CodeRabbit: no comments).

Closes #28

***

**Comment** by `coderabbitai[bot]`, 2026-12-23T23:03:25Z, https://github.com/tmathura/antigravity-plugin-cc/pull/61#issuecomment-8012272296

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- recent_review_status_start -->

No actionable comments were generated in the recent review.

<!-- recent_review_status_end -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-unassessed-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minimal</strong> · up to <code>fe6f4</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **⚪ Minimal** · up to `fe6f4`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"fe6f4c2cbc4adbbf96aaeb669ea1cc59752610c3","coveredCommitId":"fe6f4c2cbc4adbbf96aaeb669ea1cc59752610c3","kind":"reviewed"} -->

The change lets local reviews end after fixes when no finding changes a requirement or contract, while preserving PR review completion and checks for unapplied findings. No concrete merge-blocking defect is established; the judgment-based stopping rules are not directly tested.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The review-loop guidance adds an end condition for rounds with no finding that changes a requirement or contract. It updates finding criteria, round records, resume behavior, and manual, automatic, and PR review instructions. A test verifies that the rejected-finding collector excludes other round-record lines.

**Changes: Review Loop End Conditions**

|Layer / File(s)|Summary|
|:---|:---|
|**Finding criteria and loop records** <br> `.claude/skills/workflow-common/REVIEW-LOOP.md`, `.claude/skills/workflow-common/REFERENCE.md`, `tests/collect-rejected.test.mjs`|The guidance defines which findings to fix or reject, adds the contract-based end condition, and records review state. The test checks that the collector returns only `rejected:` entries.|
|**Workflow handling** <br> `.claude/skills/workflow-manual/SKILL.md`, `.claude/skills/workflow-auto/SKILL.md`, `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`, `.claude/settings.json`, `docs/development.md`|The manual and automatic workflows, PR review loop, compact hook, and development instructions apply the updated end conditions, resume behavior, and review steps.|

<!-- change_assessment_start -->


**Estimated code review effort:** 3 (Moderate) | ~20 minutes

<!-- change_assessment_commit:"fe6f4c2cbc4adbbf96aaeb669ea1cc59752610c3" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p3","manual":false} -->
**Change:** Other · **Severity of issue fixed:** Low
<!-- change_assessment_end -->

### Sequence Diagram(s)

```mermaid
sequenceDiagram
  Reviewer->>workflow-manual: Submit review findings
  workflow-manual->>REVIEW-LOOP.md: Check end conditions
  REVIEW-LOOP.md-->>workflow-manual: Return loop status
  workflow-manual->>Round record: Record review state
  workflow-manual-->>Reviewer: Continue review or end loop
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#28`] End a review loop when no finding changes a contract" matches the main change: the PR adds a third local review-loop end condition that applies when no finding changes a requirement o… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Directly linked issue `#28` has no coding requirement beyond workflow text, so the implementation is text in the review-loop files and one test. Covered at the reviewed head: (1) REVIEW-LOOP.md gives th… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Checked the settings.json diff directly. The raw summary said the compact hook also adds release-step resume text. The diff shows that the release sentence was already present at the base. The only ad… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#28`] End a review loop when no finding changes a contract" matches the main change: the PR adds a third local review-loop end condition that applies when no finding changes a requirement or contract. The title is specific and tied to the linked issue `#28`. Minor gap: it omits the issue's related updates (not-applied recording, resume behavior, wording-only rule removal), which is acceptable because a title need not cover every detail.

</dd>
</dl>
</details>

<details>
<summary><strong>Full details: Linked Issues check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

Directly linked issue `#28` has no coding requirement beyond workflow text, so the implementation is text in the review-loop files and one test. Covered at the reviewed head: (1) REVIEW-LOOP.md gives three end conditions in order, with condition 3 tested after fixes and checks. The section "No requirement or contract change" lists when condition 3 is not true: missing ready-reviewer report, unapplied finding, or HEAD moved. (2) No round limit is added or changed. The PR-REVIEW-LOOP.md diff keeps the existing 20-round limit and adds only a repeat rule and the end line for the local round in a PR round. (3) REFERENCE.md "Checking review findings" has the rare-case rule, and the "from round 3 on" rule is removed per the PR summary. (4) workflow-manual asks before ending, and workflow-auto ends the loop and lists findings under "To verify". A fix that changes an existing test is asked, or held under workflow-auto. (5) The record lines (`not applied:`, `reviewed head:`, `loop ended:`) are defined, and the settings.json resume hook reads the end line. (6) tests/collect-rejected.test.mjs covers the collector leaving new record lines out. (7) docs/development.md is updated per the PR summary. Limits: I checked the PR-REVIEW-LOOP.md and .claude/settings.json diffs directly. The other files, the docs/development.md text, and the reported test and build results were not re-run or fully read, so they rest on the PR summary.

</dd>
</dl>
</details>

<details>
<summary><strong>Full details: Out of Scope Changes check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

Checked the settings.json diff directly. The raw summary said the compact hook also adds release-step resume text. The diff shows that the release sentence was already present at the base. The only added text is the review-loop sentence ("an end line that counts in its record is the proof that the loop ended"), which is in scope for issue `#28`'s resume requirement. The PR-REVIEW-LOOP.md diff changes only the local round inside a PR round, the ask conditions, and the 20-round limit that already exists. Other changed files (REVIEW-LOOP.md, REFERENCE.md, workflow-auto/manual SKILL.md, docs/development.md, the collector test) match the issue's listed files. The docs/development.md note about continuing without an unavailable Codex or Copilot reviewer was not checked against the base; it may be existing text. No unrelated change was demonstrated.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=61)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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
- **Run ID**: `0790af1e-05e7-4388-8446-059518c30c06`

</dd>
</dl>
</details>

<details>
<summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</strong></summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between ec517353d8d3b8388c5b79320bba59f2bb50a5fc and fe6f4c2cbc4adbbf96aaeb669ea1cc59752610c3.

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
* `.claude/skills/workflow-common/PR-REVIEW-LOOP.md`
* `.claude/skills/workflow-common/REFERENCE.md`
* `.claude/skills/workflow-common/REVIEW-LOOP.md`
* `.claude/skills/workflow-manual/SKILL.md`
* `docs/development.md`
* `tests/collect-rejected.test.mjs`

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


<!-- [left out: 15200 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `fe6f4c2cbc4adbbf96aaeb669ea1cc59752610c3`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-23T23:05:22Z, https://github.com/tmathura/antigravity-plugin-cc/pull/61#pullrequestreview-6488256398

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues remain for the updated local review-loop stopping rules.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Adds an earlier stopping condition for local review loops when no finding changes a requirement or contract. Plugin runtime code and existing round limits remain unchanged.

**Changes:**
- Defines stopping conditions, review records, and resume behavior.
- Updates manual, automatic, and PR workflows while preserving bot-review and CI requirements.
- Adds a test confirming the rejected-findings collector ignores new record lines.

| File | Description |
| ---- | ----------- |
| `tests/​collect-rejected.test.mjs` | Tests exclusion of new review-record lines. |
| `docs/​development.md` | Documents the updated stopping rule. |
| `.claude/​skills/​workflow-manual/​SKILL.md` | Adds owner confirmation and resume handling. |
| `.claude/​skills/​workflow-common/​REVIEW-LOOP.md` | Defines stopping conditions and required records. |
| `.claude/​skills/​workflow-common/​REFERENCE.md` | Updates rare-case triage and reporting guidance. |
| `.claude/​skills/​workflow-common/​PR-REVIEW-LOOP.md` | Applies the rule to local PR review rounds. |
| `.claude/​skills/​workflow-auto/​SKILL.md` | Adds automatic stopping and verification reporting. |
| `.claude/​settings.json` | Recognizes recorded loop completion after compaction. |
</details>

<sub>Review effort: Balanced</sub>
