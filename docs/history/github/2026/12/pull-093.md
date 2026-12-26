---
kind: "pull"
number: 93
title: "[#91] Stop the Codex server of a worktree at the cleanup"
state: "merged"
draft: false
labels: []
author: "tmathura"
created_at: "2026-12-25T21:08:11Z"
closed_at: "2026-12-25T21:13:46Z"
merged_at: "2026-12-25T21:13:46Z"
merge_commit: "6879a4e93b78e3fa6d7b85643491a1e6f41ebc2a"
head: "bugfix/91-stop-codex-server-at-cleanup"
base: "main"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/93"
headings: ["Problem","Change","Testing","Plan comparison","Review rounds"]
version_set: null
release_runs: []
---

# PR #93: [#91] Stop the Codex server of a worktree at the cleanup

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-25T21:08:11Z, https://github.com/tmathura/antigravity-plugin-cc/pull/93

## Problem

- Codex keeps a server for each folder it ran in. After a ticket was merged, the server of its worktree still ran and used about 200 MB. During this backlog run the PC ran low on memory.
- On Windows that server also locks the worktree folder. `git worktree remove` failed with `Permission denied` and left an empty folder.

## Change

Workflow text only. Not a release.

- `reviewers/codex.md`, "Background call": one command that ends the Codex server of one worktree. It uses Codex's own functions, asks only the server in that worktree's own record to end, and uses no process number. It fails when the server still runs after 10 seconds.
- `workflow-branch`, "Cleanup": run that command first, then remove the worktree. A failure does not stop the cleanup and is named in the report.

## Testing

- `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and `claude plugin validate .`: exit 0 on the last change.
- The command was run for real on Windows, in a throwaway repo with real Codex servers. Without it, `git worktree remove` failed. With it, the server and its child programs ended and the remove passed, also three times in a row with the final text. The server of another worktree kept running.
- Also tried: no record, an old record, a wrong script path, a server that never answers (fails after 10 seconds), and an empty leftover folder (stops with exit 1).
- Not run on macOS or Linux. No test covers the text itself.
- CI runs the tests on Ubuntu and Windows.

## Plan comparison

- All three (Codex, Copilot, Claude) agree on the cause, on the two files (`workflow-branch` for the order, `reviewers/codex.md` for what is special to Codex), and that Copilot CLI leaves no such process.
- Codex and Copilot use Codex's `SessionEnd` hook, as this issue prefers. Claude sends the shutdown message with Codex's own functions. Taken: the message, because the hook also stops the process with the stored number, and after a restart of the PC that can be another program.
- Copilot also planned word tests for the texts. Not taken: such a test does not show that the command works. It is tried for real instead.
- Plan review: 1 round, last result needs-attention from both. Applied: the command fails when the server still answers after about 10 seconds; the old record is removed after a good run; one line for each principle in the constitution check. Rejected: Codex: the record can be in another data folder: Codex sets its folder at each session start, so a run finds the records that it made. A few older records on this PC are in the Temp folder; for these the command says that it found no record. Codex: another session can use the same worktree: its ticket is merged. Codex: no proof without Codex: the readiness check then prints no folder, and there is no command to run. Copilot: the cleanup goes on when the command fails: it is named in the report, and a failed cleanup must not stop a merged ticket. loop ended: no finding changed a requirement or a contract

## Review rounds
Review round (`code-review`, Codex, Copilot): 3 rounds, last result Codex needs-attention, Copilot approve, code-review no finding, ended because no finding changed a requirement or a contract. Rejected findings:

- code-review: a server that this shell has no right to reach looks ended: very rare, the same user starts and ends it.
- Codex: a set GIT_WORK_TREE, or a removal at the same moment, can point the command at the server of the main checkout: very rare, and with that variable every git command of the workflow goes wrong.
- Codex: a drive that hangs can hold the command longer than 10 seconds: very rare, and the same drive would hold the rest of the cleanup.

PR review: 1 round. Copilot: no finding. CodeRabbit: not available (rate limited).

Closes #91

***

**Comment** by `coderabbitai[bot]`, 2026-12-25T21:08:18Z, https://github.com/tmathura/antigravity-plugin-cc/pull/93#issuecomment-8076466521

<!-- coderabbit-ai-generated:v1 -->

<!-- This is an auto-generated comment: summarize by coderabbit.ai -->
<!-- This is an auto-generated comment: rate limited by coderabbit.ai -->

> [!WARNING]
> ## Review limit reached
> 
> You've used all free OSS reviews for now. Wait for the free limit to reset to keep reviewing this public repository.
> 
> **Next included review available in 19 minutes.**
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
> - **Run ID**: `db72213d-c3c9-4309-8410-ac2c74d12486`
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
> Reviewing files that changed from the base of the PR and between 9eaed11c5bc9869d2770e6d8f3b8ee3b64451a57 and 666fcd75135fba9757870d046013b2730beb93ab.
> 
> </dd>
> </dl>
> </details>
> 
> <details>
> <summary><strong><picture><source media="(prefers-color-scheme: dark)" srcset="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner-dark.svg"><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/file-plus-corner.svg" width="16" height="16" align="absmiddle" alt=""></picture> Files selected for processing: 2</strong></summary>
> <dl>
> <dd>
> <br>
> 
> * `.claude/skills/workflow-branch/SKILL.md`
> * `.claude/skills/workflow-common/reviewers/codex.md`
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



Thanks for using [CodeRabbit](https://coderabbit.ai?utm_source=oss&utm_medium=github&utm_campaign=tmathura/antigravity-plugin-cc&utm_content=93)! It's free for OSS, and your support helps us grow. If you like it, consider giving us a shout-out.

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

**Review (COMMENTED, on commit `666fcd75135fba9757870d046013b2730beb93ab`)** by `copilot-pull-request-reviewer[bot]`, 2026-12-25T21:10:22Z, https://github.com/tmathura/antigravity-plugin-cc/pull/93#pullrequestreview-6510374191

<!-- ccr-overview-v2 -->

### 🟢 Approval recommended

No active review issues were identified for the documentation-only ticket-cleanup workflow update.

**No open issues** 🎉

<details>
<summary><strong>What changed in this PR</strong></summary>

Updates the ticket-cleanup workflow to stop the worktree’s Codex server before removing its folder, addressing lingering memory use and Windows folder locks. Workflow documentation only; no plugin release.

**Changes:**
- Documents targeted Codex shutdown with a 10-second timeout.
- Runs shutdown before worktree removal, reports failures without blocking cleanup, and clarifies leftover-folder guidance.

| File | Description |
| ---- | ----------- |
| `.claude/​skills/​workflow-common/​reviewers/​codex.md` | Documents targeted shutdown, safeguards, and failure handling. |
| `.claude/​skills/​workflow-branch/​SKILL.md` | Orders shutdown before removal and updates cleanup guidance. |
</details>

<sub>Review effort: Balanced</sub>
