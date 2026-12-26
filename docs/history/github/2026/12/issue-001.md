---
kind: "issue"
number: 1
title: "Bring in the project rules and ticket workflow from copilot-plugin-cc"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:35:42Z"
closed_at: "2026-12-17T14:30:10Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/1"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria"]
---

# Issue #1: Bring in the project rules and ticket workflow from copilot-plugin-cc

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:35:42Z, https://github.com/tmathura/antigravity-plugin-cc/issues/1

## Problem

The repo has only a LICENSE and a short README. It has no project rules, no Spec Kit, no ticket
workflow and no review tooling. The port of codex-plugin-cc cannot start in the way the owner works
in `tmathura/copilot-plugin-cc`.

## Expected behaviour

The repo has the same rules and tooling as `tmathura/copilot-plugin-cc`, changed for the
Antigravity CLI (`agy`). A ticket can go from plan to merge with the `workflow-*` skills.

## Solution requirements

- Bring in, from `tmathura/copilot-plugin-cc` at `5fef77a`: Spec Kit 1.1.3 (`.specify/`,
  `.claude/skills/speckit-*`, the `bug` extension), the `workflow-*` skills,
  `spec-review-page`, `.claude/settings.json`, `.github/ISSUE_TEMPLATE/bug_report.yml`,
  `.github/dependabot.yml`, `SECURITY.md`, `CLAUDE.md`, `docs/conventions.md`,
  `docs/development.md`, and the tests of this tooling.
- Do not bring in the copilot spec folders, bug folders or plugin code.
- Write the constitution for this repo, version 1.0.0. Keep the copilot principles. Change them for
  `agy`. Add `copilot-plugin-cc` as a sister repo: its code may be read and ported, through a
  ticket that names the copilot PR. `openai/codex-plugin-cc` stays the only upstream.
- Keep Codex and Copilot as the review tools of the workflow. Change only what names this repo, its
  plugin folder (`plugins/antigravity/`) or its commands (`/antigravity:*`).
- Leave out the plugin docs (`docs/architecture.md`, `docs/configuration.md`,
  `docs/operations.md`). The port tickets write them.
- No runtime npm dependency.

## Acceptance criteria

- [x] `npm test` passes for the tooling tests.
- [x] No file names `tmathura/copilot-plugin-cc` as this repo, or `plugins/copilot/` as the plugin
      folder.
- [x] `NOTICE` lists Spec Kit and the files taken from `copilot-plugin-cc`.
- [x] The PR lists the files taken from `copilot-plugin-cc` and says they were read line by line.
