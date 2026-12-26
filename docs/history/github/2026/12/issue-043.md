---
kind: "issue"
number: 43
title: "Deny pushes to main, force-pushes and edits of Spec Kit files in the shared settings"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:00Z"
closed_at: "2026-12-25T22:42:21Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/43"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #43: Deny pushes to main, force-pushes and edits of Spec Kit files in the shared settings

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:00Z, https://github.com/tmathura/antigravity-plugin-cc/issues/43

## Problem

"Never commit or push on `main`" and "Never force-push" (`.claude/skills/workflow-common/REFERENCE.md:187-191`) are only text. So is "managed, do not edit" for the Spec Kit skills in `CLAUDE.md`. A long auto run with a summarized context can break them. `.claude/settings.json` has no `permissions` block.

tmathura/copilot-plugin-cc#195 tracks this there.

## Expected behaviour

Claude Code refuses these actions in every clone, whatever the context of the session holds. Each workflow step still runs.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Add `permissions.deny` for: a push to `main`; a force-push; and Edit and Write on `.specify/templates/**`, `.specify/scripts/**`, `.specify/extensions/**` and `.claude/skills/speckit-*/**`.
- Check each pattern against the commands that the skills run. Release step 10 uses `git reset --hard` and `git clean -fd` in a throwaway repo (`RELEASE.md:189`), and the page retry uses `git restore` (`REFERENCE.md:275`). Do not block these.
- The push of a release tag (#38) must still work.
- The upgrade with the `specify` CLI must still work. Say how in `docs/development.md`.
- Add `permissions.allow` for read-only calls that the workflow runs often, such as `git log`, `git diff`, `git status`, `gh pr view` and `gh issue view`. Allow nothing that writes.
- `workflow-auto` never changes the `permissions` block, unless the ticket itself asks for it. Other tickets still change the hook text in the same file.
- Extend `tests/shared-settings.test.mjs`.
- Update "Shared settings" in `CLAUDE.md`.
- Run after #38.

## Acceptance criteria

- [x] The deny list and the allow list are in `.claude/settings.json`, and the test checks both.
- [x] The PR body lists the workflow commands that were checked against the deny list.
- [x] The allow list holds only read-only calls.
- [x] The rule about the `permissions` block is in `workflow-auto`.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: deny the forms of a push to `main` and of a force push, deny edits of the four managed folders, keep the allow list small and read-only, and try or test the commands of the workflow against the rules.
- From Codex: the plan in copilot-plugin-cc#195 (no code there yet), rules for `git -C` and `git -c`, the same push rules for PowerShell, no broad git allow rule because of `--output`, and a trial with the real Claude Code. The trial was done.
- Codex and Copilot allow exact git calls such as `git diff --staged`. Not taken: Claude Code runs the read-only forms of git without a question already.
- Codex anchors the `Edit` rules at the root. The plan uses `**/`, so that a session in the main checkout cannot edit these files in a worktree below it.
- Copilot adds `Write` rules. Not taken: Claude Code never matches them, and `Edit` covers the Write tool (tried).
- Plan review round 1: both `needs-attention`. Applied: the forms `--mirror`, `-uf` and `--all` (Codex); git calls in the allow list, and a test of the exact list (both); a real `specify` upgrade in a throwaway clone (Codex); the checked commands in the PR body (both); the Constitution Check (Codex). Rejected: both: a plain `git push` or `git push -u origin HEAD` on `main` is not refused: a rule sees only the text of the command, and refusing it would also stop the push of each ticket branch; the limit is in CLAUDE.md. Codex: `git push origin tag main` is refused too: very rare. Codex: run `npm test` and not `npm run test:short`: the same tests.
- Plan review round 2, the last: both `needs-attention`. Applied: the upgrade trial must write a managed file (Codex). Rejected: both: other joined short options, such as `-qf` and `-vf`: very rare, and a pattern for all of them would also stop `git push -u origin feature/...`. Codex: `--branches`: very rare. Codex: `git status` refreshes the index: that changes no content, and Claude Code itself runs it as read-only. Copilot: `exec git push origin main` is not refused: not true, the later trial shows that Claude Code refuses it. loop ended: no finding changed a requirement or a contract
