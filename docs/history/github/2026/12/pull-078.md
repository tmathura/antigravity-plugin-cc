---
kind: "pull"
number: 78
title: "[#37] Check the staged text of bug notes before each commit"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T10:55:05Z"
closed_at: "2026-12-25T10:59:20Z"
merged_at: "2026-12-25T10:59:20Z"
merge_commit: "739ccb7c8ee1a41a2fd98d9b576fad31a6752de1"
head: "bugfix/37-check-staged-bug-notes"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/78"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #78: [#37] Check the staged text of bug notes before each commit

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T10:55:05Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78

## Problem

The check for secrets in bug notes read the files on disk, but a commit holds the staged copy. When a note with a token was staged, the check removed the token on disk only, and the commit still held it. Tried in a throwaway repo with the old steps: the staged diff still shows the token.

`workflow-commit` also ignored a passed file list when something was staged already, and **Pick files** could leave a change of the ticket out with no report.

## Change

- `workflow-commit` step 3 now stages first. A passed file list is always staged. A failed `git add`, or a command that would stage a change left out on purpose, stops the commit. With no list and something staged, the skill asks whether to stage the ticket's other changes too. **Pick files** is gone. Step 8 names each change that was left out.
- `workflow-commit` step 4 checks the bug notes after the staging. The rule stays in `BUG-TRIAGE.md` "Input", and the skill only points to it.
- The rule checks `git diff --staged --text -- .specify/bugs/`. `--text` is needed because `.gitattributes` hides the text of `review.html` in a plain diff. After a removal, the file is staged again only when it has no other unstaged change. If it has one, the skill stops and reports. A find in a generated review page stops the commit, because the text comes from the Markdown.
- `docs/development.md` links to the rule and no longer repeats it.

No plugin file changes, so this is not a release. No code comes from copilot-plugin-cc: its #173 is still open.

## Testing

`npm ci --include=dev`, `npm run build`, `npm run test:short` (the tests of `npm test`: 907 passed, none failed), `npm run check-version` and `claude plugin validate .` pass locally. CI runs `npm test` on Linux and Windows.

The paths, walked through with real git commands in a throwaway repo:

| Path | Result |
| --- | --- |
| File list, another file staged before | Both files are staged |
| `git add -u`, with a new file on disk | Tracked changes are staged. `git status` still lists the new file, so step 3 handles it |
| Staged before the call, note with a token, no other change | The check finds 1. After removal and staging again it finds 0, and the commit holds 0 |
| Same, but the note also has an unstaged change | `git diff --name-only` names the file: stop, no commit |
| Staged deletion plus a file list | The deletion stays, and the listed file is staged. If the list names the deleted file, `git add` fails (exit 128) and stages nothing, so the skill leaves that file out of the command |
| Token only on a removed line | No find |
| `--allow-empty` | The tree must be clean. The commit holds no file |

The skill text itself has no automated test. The walk-through checks the git behaviour that the text relies on.

## Plan comparison

Codex, Copilot and Claude each wrote a plan from the issue text alone.

- **All agree:** stage first, then check `git diff --staged -- .specify/bugs/`. Stage a cleaned file again only when it has no other unstaged change, else stop. Always stage a passed file list. Remove **Pick files**. Keep the rule in `BUG-TRIAGE.md` with a pointer in `workflow-commit`. Not a release.
- **Taken from Codex:** a listed file with a part that was left out on purpose stops the commit before anything is staged. Check again after each new staging.
- **Taken from Copilot:** text on a removed line of the diff is not in the commit, so it is no find.
- **Only in Claude's plan:** `git add -- <list>` stages nothing when the list names a file whose deletion is staged already (tried: exit 128). The rule that removes a review page passes such a list, so those files are left out of the `git add`.
- **Not taken:** Copilot's test that looks for these sentences in the skill files. It would test the wording, not the behaviour. The paths are walked through with real git commands in the PR body instead.

Plan review: 3 rounds. Codex: needs-attention (its last finding is rejected), Copilot: approve. The rounds added: stop when a command would stage a change that was left out on purpose, stop when `git add` fails, and `--text` in the check, because `.gitattributes` hides the text of `review.html` in a plain diff. Rejected:

- Codex: `git diff --name-only` can fail and print nothing: rare case, a git error is shown and seen.
- Codex: the merge commit of `pr-and-merge.md` does not use `workflow-commit`: the rule in `BUG-TRIAGE.md` already holds for each commit of the bug folder, and a merge conflict in a bug note is a rare case.
- Codex, Copilot: the plan runs `npm run test:short`, not `npm test`: `REFERENCE.md` "Commands" sets this. It runs the same tests, and CI runs `npm test`.
- Codex: the cleanup can leave nothing staged, and step 8 then reports the old commit: rare case, and `git commit` fails with a visible error.
- Codex: the staged diff shows a secret in the session output: `main` prints the same diff in step 2, and the issue does not ask to change that.

loop ended: no finding changed a requirement or a contract

## Review rounds

Review round (`code-review`, Codex, Copilot): 4 rounds, last result `code-review` 1 finding (rejected), Codex needs-attention (1 finding, rejected), Copilot approve, ended because no finding changed a requirement or a contract. Rejected findings:

- code-review: a commit with a file list can hold other files that were staged before: `main` commits them too, and step 2 shows them.
- code-review: the staged diff does not show a secret that an earlier commit of the branch holds: the issue asks for this command, and each commit is checked.
- code-review: with no list, one tracked change left out on purpose stops the commit: the issue removes **Pick files**, and a file list covers this case.
- code-review: the recommended answer can stage a change that the user left out on purpose: the user is asked and can answer **Leave them out**, and an auto resume stops when the worktree has changes.
- Codex: a user can stage a secret while the commit question is open: rare case, and `main` has the same gap.
- Codex: the last staging bullet can undo a staged deletion when a copy of the file is still on disk: rare case, and that bullet already keeps out what was left out on purpose.

PR review: 1 round. Copilot: no finding. CodeRabbit: 1 finding, rejected: check the complete staged file, not only the staged diff: the issue asks for the staged diff, and the check runs before each commit of the bug folder.

Closes #37

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T10:55:13Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#issuecomment-8064039389

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<strong>Merge Risk:</strong> <strong><picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/risk-low-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Low</strong> · up to <code>f4859</code>

<!-- final_review_risk_start -->
<!-- final_review_risk_label
**Merge Risk:** **🔵 Low** · up to `f4859`
-->
<!-- final_review_risk_coverage:{"sourceCommitId":"f4859a07b2a65cb60a6ab3394c9ea185393f2a4d","coveredCommitId":"f4859a07b2a65cb60a6ab3394c9ea185393f2a4d","kind":"reviewed"} -->

The workflow improves staging and checks staged bug-note text, but its patch-only scan can miss an existing credential elsewhere in an edited file. This is a bounded validation gap suitable for owner awareness or follow-up; no newly introduced credential exposure is established.
<!-- final_review_risk_end -->
<!-- walkthrough_start -->

<details>
<summary><strong>Walkthrough</strong></summary>
<dl>
<dd>
<br>

The commit workflow now stages selected ticket changes before checking bug notes. Bug-note checks inspect staged text, and the development guide points to the shared triage rule.

**Changes: Commit workflow**

|Layer / File(s)|Summary|
|:---|:---|
|**Stage ticket changes and report omissions** <br> `.claude/skills/workflow-commit/SKILL.md`|Passed file lists are staged even when changes are already staged. The workflow asks about other ticket changes, stops on staging errors, and reports changes left out.|
|**Check staged bug-note text** <br> `.claude/skills/workflow-common/BUG-TRIAGE.md`, `docs/development.md`|The bug-triage rule checks staged text with `git diff --staged --text`. It stops for findings in generated `review.html` or when other unstaged changes exist; otherwise it removes the finding, restages the file, and checks again. The development guide points to this rule.|

<!-- change_assessment_start -->


**Estimated code review effort:** 2 (Simple) | ~10 minutes

<!-- change_assessment_commit:"f4859a07b2a65cb60a6ab3394c9ea185393f2a4d" -->
<!-- change_assessment_priority:{"version":1,"urgency":"p2","manual":false} -->
**Change:** Bug fix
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
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Title check | The title "[`#37`] Check the staged text of bug notes before each commit" matches the main change. The PR makes the workflow check staged bug-note text, using a text-mode staged diff, before each commit… |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Linked Issues check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Out of Scope Changes check | Details from the previous assessment are unavailable. |
| ![Passed](https://storage.googleapis.com/coderabbit_public_assets/pre-merge-checks-passed.svg)&nbsp;Description Check | Check skipped - CodeRabbit’s high-level summary is enabled. |

<details>
<summary><strong>Full details: Title check</strong></summary>
<dl>
<dd>
<br>

**Explanation**

The title "[`#37`] Check the staged text of bug notes before each commit" matches the main change. The PR makes the workflow check staged bug-note text, using a text-mode staged diff, before each commit. It fits the linked issue `#37` objective. The title names the primary change and omits secondary changes such as removing Pick files, file-list staging, and the status report. That omission is acceptable because the title does not need every detail.

</dd>
</dl>
</details>

</dd>
</dl>
</details>

<!-- pre_merge_checks_walkthrough_end -->
<!-- tips_start -->



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=78)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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


<!-- [left out: 8740 characters of encoded text] -->

<!-- internal state end -->

***

**Review (COMMENTED, on commit `f4859a07b2a65cb60a6ab3394c9ea185393f2a4d`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T10:57:06Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#pullrequestreview-6506849087

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues are reported for these workflow-guidance updates.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Addresses #37 by checking staged bug-note text before commits and making omitted ticket changes explicit. This updates workflow guidance only; no plugin release is needed.

**Changes:**
- Stage requested files before checking for secrets.
- Centralize staged-text checks and safe cleanup rules.
- Add staging safeguards and report changes left out.

| File | Description |
| ---- | ----------- |
| `docs/​development.md` | Links to the centralized check instead of repeating it. |
| `.claude/​skills/​workflow-common/​BUG-TRIAGE.md` | Defines staged-text scanning and safe cleanup rules. |
| `.claude/​skills/​workflow-commit/​SKILL.md` | Reorders staging and checking; adds safeguards and omission reporting. |
</details>

<sub>Review effort: Balanced</sub>

***

**Review (COMMENTED, on commit `f4859a07b2a65cb60a6ab3394c9ea185393f2a4d`)** by `coderabbitai[bot]`, 2026-12-25T10:57:52Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#pullrequestreview-6506853003

<!-- coderabbit-ai-generated:v1 -->

<!-- actionable-findings-layout:v1 -->

## Review comments

#### Inline Comments

<dl><dd>

<details>
<summary>&nbsp;&nbsp;<sub><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/compact-v1/minor-dark.svg" /><source media="(prefers-color-scheme: light)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/compact-v1/minor.svg" /><img width="37" height="16" alt="Minor" src="https://storage.googleapis.com/coderabbit_public_assets/review-finding-badges-v1/compact-v1/minor.svg" /></picture></sub> · 1</summary>

<dl><dd>

<ol>
<li>Check the complete staged contents of changed bug files.<!-- actionable-inline:8ce85df031dbbc948f0a61d409265b2738587f0ca5518292847a25b7df8bacab --></li>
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
- **Run ID**: `4f8ef8cb-7f55-4d5b-90fb-c7ff174016d7`

</dd>
</dl>
</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/git-commit-horizontal.svg" width="16" height="16" align="absmiddle" alt=""></picture> Commits</summary>
<dl>
<dd>
<br>

Reviewing files that changed from the base of the PR and between 6346676992544f713e870fe6e0d58e0bac84cd83 and f4859a07b2a65cb60a6ab3394c9ea185393f2a4d.

</dd>
</dl>
</details>

<details>
<summary><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 3</summary>
<dl>
<dd>
<br>

* `.claude/skills/workflow-commit/SKILL.md`
* `.claude/skills/workflow-common/BUG-TRIAGE.md`
* `docs/development.md`

</dd>
</dl>
</details>

**Included review availability:** This review used your included allowance. Your plan provides up to 1 included review per hour; 0 remain after this review.

</dd>
</dl>
</details>
</h6>

<!-- This is an auto-generated comment by CodeRabbit for review status -->

<!-- coderabbit-review-publication v1 publication=4aa83566-b783-4c07-b1c0-4a2ae9a85d39 attempt=28b5cca9-f14d-4ad3-a0c3-571a05ec118d batch=1/1 -->

***

**Review (COMMENTED, on commit `f4859a07b2a65cb60a6ab3394c9ea185393f2a4d`)** by `tmathura`, 2026-12-25T10:58:27Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#pullrequestreview-6506856061

_(empty)_

***

**Review (COMMENTED, on commit `f4859a07b2a65cb60a6ab3394c9ea185393f2a4d`)** by `coderabbitai[bot]`, 2026-12-25T10:58:53Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#pullrequestreview-6506858745

_(empty)_

***

**Review thread on `.claude/skills/workflow-common/BUG-TRIAGE.md` line 21 (resolved)** by `coderabbitai`, 2026-12-25T10:57:52Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#discussion_r5054520829

<!-- coderabbit-ai-generated:v1 -->

**<picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/amber-16.svg" width="16" height="16" align="absmiddle" alt=""></picture> Minor** · **Security & Privacy** · **<picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/shield-plus-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/shield-plus.svg" width="16" height="16" align="absmiddle" alt=""></picture> Detected with Advanced Tier** · **Quick win**

**Check the complete staged contents of changed bug files.**

`git diff --staged --text` only shows patch hunks, not the complete staged files. If a tracked bug note contains a credential outside the context of a staged edit, this check misses it even though the resulting commit still contains it. That falls short of the instruction to check the text the commit will hold.

Inspect each changed file’s staged blob, excluding deletions. Removing an existing credential from the next commit does not remove it from earlier history; report that separately if one is found.

<!-- fingerprinting:phantom:triton:okapi -->

<!-- cr-indicator-types:potential_issue -->

<!-- cr-comment:v1:bfab0a6fa364340f392f0396 -->

<!-- This is an auto-generated comment by CodeRabbit -->

***

**Reply in the thread** by `tmathura`, 2026-12-25T10:58:27Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#discussion_r5054523645

Rejected, for the same reason as in review round 1. The issue asks for the staged diff (`git diff --staged -- .specify/bugs/`), and the check runs before each commit of the bug folder, so text that is already in a file was checked when it was committed. A credential in an earlier commit is not removed by a check of the next commit, as the finding also says.

***

**Reply in the thread** by `coderabbitai`, 2026-12-25T10:58:53Z, https://github.com/tmathura/antigravity-plugin-cc/pull/78#discussion_r5054525491

<!-- coderabbit-ai-generated:v1 -->

@tmathura You’re right. The requested check covers the staged diff, not a full scan of existing bug-note contents. I withdraw the finding.

<!-- <review_comment_withdrawn> -->

Review thread resolved.

<sub><i>You are interacting with an AI system.</i></sub>

<!-- This is an auto-generated reply by CodeRabbit -->
