---
kind: "issue"
number: 26
title: "Pause the macOS job in CI"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T20:37:55Z"
closed_at: "2026-12-23T20:50:03Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/26"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria"]
---

# Issue #26: Pause the macOS job in CI

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T20:37:55Z, https://github.com/tmathura/antigravity-plugin-cc/issues/26

## Problem
GitHub often gives the job `CI (macos-latest)` no runner. The job then waits about 15 minutes and is cancelled with "The job was not acquired by Runner of type hosted even after multiple attempts". It is a required check on `main` (ruleset "Protect main + Copilot review"), so it blocks PRs that have no fault. The sister repo paused its job for the same reason (tmathura/copilot-plugin-cc#244).

## Expected behaviour
For now, CI runs on Ubuntu and Windows only, and a PR can merge without a macOS job.

## Solution requirements
- Take `macos-latest` out of the matrix in `.github/workflows/pull-request-ci.yml`.
- Take `CI (macos-latest)` out of the required checks of the ruleset on `main`, when the PR is ready to merge. The other rules stay.
- Correct each text that says CI runs on macOS: the constitution (Principle VI), `README.md`, `docs/development.md`, and the workflow files `REFERENCE.md` and `workflow-manual/SKILL.md`.
- Do not edit the spec folders and bug notes of merged tickets. They are history.
- The plugin must still work on macOS (constitution, Principle V). Code and tests for macOS stay.
- Say how to turn the job on again, in the order that does not block other PRs.

## Acceptance criteria
- [x] A PR gets the jobs `CI (ubuntu-latest)` and `CI (windows-latest)`, and no macOS job.
- [x] The ruleset requires these two jobs, and nothing else in it changed.
- [x] No current rule or doc says that CI runs on macOS today.
- [x] `docs/development.md` says how to turn the macOS job on again.
