---
kind: "issue"
number: 4
title: "Port the shared runtime modules"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-17T09:40:33Z"
closed_at: "2026-12-22T15:11:39Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/4"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #4: Port the shared runtime modules

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:40:33Z, https://github.com/tmathura/antigravity-plugin-cc/issues/4

## Problem

Every command needs the shared runtime modules: argument parsing, files, git, processes, state, job tracking, job control, workspace, rendering and prompts. They are not ported yet.

Spec: `.specify/specs/002-antigravity-plugin-port/` (from #2). Upstream is openai/codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346` (v1.0.6). Follow the porting rules in `tasks.md`: read each upstream file line by line, apply its rows in `call-site-map.md`, mark changed files, and list the ported files and the upstream commit in the PR. Code taken from copilot-plugin-cc lists the copilot commit too. Add this ticket's differences to the README section "Differences from the Codex plugin".

The tasks are `tasks.md` Phase 3, T021 to T032 (spec merged in #2).

## Expected behaviour

The shared modules exist in `plugins/antigravity/scripts/lib/`, ported from upstream with their tests. Child processes never start through a shell. No `agy` call exists yet.

## Solution requirements

- `tasks.md` Phase 3, tasks T021 to T032. Where this list and the tasks differ, the tasks win (they were reviewed with the spec).
- Port `args`, `fs`, `process`, `git`, `state`, `tracked-jobs`, `job-control`, `workspace`, `render` and `prompts`, with their upstream tests.
- Carry over the copilot-plugin-cc fixes that #2 lists for shared code, each checked against this repo first.
- `process.mjs` starts every child with `shell: false`, with one helper for Windows `.cmd` shims.
- Create `antigravity.mjs` with only what these modules need.

## Acceptance criteria

- [x] Tests prove that `runCommand` never uses a shell, and that arguments with spaces and shell characters reach the child unchanged.
- [x] Tests cover a non-zero exit and a process tree kill.
- [x] Git tests pass in a repository path with spaces.
- [x] State tests cover processes that add jobs at the same time, and a stale lock.
- [x] `claude plugin validate .` and `npm test` pass.

## Plan comparison

Codex and Copilot each wrote a plan from the issue text alone.

- **Agreed:** all three plans follow T021 to T032: port the copilot versions of the shared modules, no shell, tests with the code, and only `getSessionRuntimeStatus` in `antigravity.mjs`.
- **From Codex:** a test that passes `shell: true` to `runCommand` and proves that the arguments still arrive unchanged.
- **From Copilot:** exported helpers in `state.mjs` for the placement check and the owner-only folders, and a writer that holds back the last bytes of each chunk, so that a key split over two chunks is replaced.
- **Different:** nothing that needs the owner's decision.

Spec: .specify/specs/002-antigravity-plugin-port/
