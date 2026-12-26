---
kind: "release"
id: 498455096
tag: "v1.0.2"
name: "v1.0.2"
draft: false
prerelease: false
author: "tmathura"
created_at: "2026-12-26T13:30:38Z"
published_at: "2026-12-26T13:40:25Z"
target: "main"
tag_commit: "35da8bf6f3d3178012073d3949c0abbb0c57889b"
url: "https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.2"
---

# Release v1.0.2

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Notes** by `tmathura`, 2026-12-26T13:40:25Z, https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.2

- On a busy Windows computer, cancel and the end of a Claude session no longer leave a running job process behind
  because Windows did not list it for a moment. The plugin now looks a second time before it takes a process for
  ended. The check of the state lock's owner does the same.


## What's Changed
* [#32] Split the release record rules out of RELEASE.md by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/74
* [#33] Keep the reviewers in one list with one file per reviewer by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/75
* [#34] Run implementation, tests and finding checks in subagents by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/76
* [#35] Remove rules for rare cases from the workflow skills by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/77
* [#37] Check the staged text of bug notes before each commit by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/78
* [#36] Push only reviewed commits and edit only an open PR by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/79
* [#38] Publish a release only on the commit that was tested by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/80
* [#44] Make the review poll survive a gh outage and see each review by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/81
* [#82] Stop a state lock test from failing on a slow computer by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/83
* [#40] Bound the CI wait and tighten the checks before a merge by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/84
* [#85] Do not count a CodeRabbit thread reply as a review in the poll by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/87
* [#86] Skip a rate-limited CodeRabbit in the PR review loop by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/88
* [#39] Hold the run for a waiting release and one CI fix ticket by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/89
* [#41] Resume a ticket from its real state on GitHub by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/90
* [#91] Stop the Codex server of a worktree at the cleanup by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/93
* [#92] Make two timing tests pass on a busy computer by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/94
* [#43] Deny pushes to main, force pushes and Spec Kit edits by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/96
* [#45] Read every review thread and Copilot body finding by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/97
* [#46] Record every review finding in one fixed form by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/98
* [#47] Keep the reason for each change in the squash commit by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/99
* [#51] Ask the owner about scope and open requirements by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/100
* [#54] Run speckit-analyze until it is clean by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/102
* [#42] Give resume a table of where each state goes on by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/103
* [#48] State each spec fact in one file by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/104
* [#50] See a bug test fail before the fix by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/105
* [#52] Take the owner's instructions in workflow-auto by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/107
* [#53] Give spec and assessment reviews their own text by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/108
* [#49] Allow a needed refactor and reuse code first by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/109
* [#55] Read the planning folder at session start by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/110
* [#56] Tick the acceptance criteria after the merge by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/111
* [#57] Build the spec review page as Markdown by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/112
* [#59] Post each plan review round on the issue by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/113
* [#58] Colour changed boxes on the spec review page by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/114
* [#60] Let workflow-auto start from a new task text by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/115
* [#63] Export the history of each ticket to the repo by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/116
* [#63] Export the history of #63 by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/117
* [#101] Look twice before a missing pipe means an ended process by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/118


**Full Changelog**: https://github.com/tmathura/antigravity-plugin-cc/compare/v1.0.1...v1.0.2
