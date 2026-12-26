---
kind: "issue"
number: 6
title: "Add /antigravity:review and /antigravity:adversarial-review"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:40Z"
closed_at: "2026-12-23T00:35:44Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/6"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Notes from #4","Plan comparison"]
---

# Issue #6: Add /antigravity:review and /antigravity:adversarial-review

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:40Z, https://github.com/tmathura/antigravity-plugin-cc/issues/6

## Problem

Users cannot ask `agy` for a code review from Claude Code yet.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 5, T048 to T058 (spec merged in #2).

## Expected behaviour

`/antigravity:review` and `/antigravity:adversarial-review` work as upstream's do, and cannot change the target repo or any remote.

## Solution requirements

- `tasks.md` Phase 5, tasks T048 to T058. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- Port the two commands, their prompts, the review output schema and the companion subcommands.
- Run every review with the read-only settings that #2 proved. Refuse to run when read-only cannot be set or checked.
- A review whose run reports a permission mode that is not read-only fails.

## Acceptance criteria

- [x] Tests prove that a review fails when the fake `agy` reports a write, a non-read-only permission mode, or an `always-proceed` mode.
- [x] Tests prove the repo is unchanged after a review (status, index, stash, HEAD, file hashes).
- [x] Tests cover broken JSON output, a non-zero exit and a timeout.
- [x] `claude plugin validate .` and `npm test` pass.

## Notes from #4

Scope change, 2026-12-22: the review of #4 (PR #14) found these points, which this ticket must handle.

- The 128 KiB default of the collector in `git.mjs` is for the diff alone. The review must measure the whole stdin line, as research.md section 7 says.
- Print `target.label`, never `target.baseRef` or `fullBaseRef`, also in `--json` output. Those two hold the exact branch name for git, with no API key replaced.

## Plan comparison

Codex and Copilot each planned from this issue alone. Claude's plan comes from the tasks and the same code in copilot-plugin-cc.

- **Agree:** port the two commands, the prompts, the schema and the result skill as copilot-plugin-cc has them. Use the existing review profile, collector, patch writer and job helpers. Prepare the review inside the adapter's run folder. Measure the whole stdin line; above 128 KiB, or when the inline text would leave something out, use patch files, then one `patches.txt`, then refuse. Print only `target.label`.
- **Differ:** Copilot allows for changes in `git.mjs`. Only one is needed: the text that tells `agy` where the change is must be available for both cases, because the choice for patch files can come after the context is collected. Copilot also lists the plugin's `NOTICE`; its general text covers these files already, so it does not change.
- **Taken from them:** one preparation path for both commands (both), and a snapshot of status, index, stash, HEAD and file hashes in the tests for both commands (both).
- **Not taken:** new tests for cases that the tests of `git.mjs` and of the adapter cover already. The new tests prove that the two commands use that code.

Spec: .specify/specs/002-antigravity-plugin-port/
