---
kind: "issue"
number: 2
title: "Choose the agy transport and map the Codex calls"
state: "closed"
state_reason: "completed"
labels: ["documentation"]
author: "tmathura"
created_at: "2026-12-17T09:39:58Z"
closed_at: "2026-12-18T21:37:35Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/2"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #2: Choose the agy transport and map the Codex calls

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-17T09:39:58Z, https://github.com/tmathura/antigravity-plugin-cc/issues/2

## Problem

The port of openai/codex-plugin-cc v1.0.6 (commit `db52e28f4d9ded852ab3942cea316258ae4ef346`)
needs an `agy` transport and a full map of upstream's Codex calls before any plugin code exists.
The constitution (Principle III) asks a feature spec to choose the transport. It compares permission
control (permission rules, modes, the terminal sandbox), streaming, cancel, conversations, Windows
support and CLI version support first, and closeness to upstream second.

What the docs say (antigravity.google/docs/cli, read 2026-12-17) that the spec must settle:

- There is no documented read-only mode. A review must build one from `--mode`, `--settings`
  (`permissions.deny`, `toolPermission`, `allowNonWorkspaceAccess`) and checks on the output.
- `agy -p` runs in `auto` mode when no mode is set (v1.5.7 and later). `auto` approves workspace
  edits.
- In print mode, a tool that needs approval is refused, but the run still exits `0`. Only stderr and
  the `stream-json` events show it.
- It is not documented whether `--settings` merges or replaces the user's `permissions` arrays, nor
  whether `plan` mode is enforced read-only.
- `agy --version` is not documented. `agy login --status` is (exit 0 or 1).
- A community plugin reports that `agy -p` can hang on native Windows without a console. The
  release run is on Windows.
- The stream tool names (`run_command`, `write_to_file`) differ from the rule names (`command`,
  `write_file`).

## Expected behaviour

The repo holds the Spec Kit feature `.specify/specs/002-antigravity-plugin-port/`. It records the
chosen transport with its evidence, maps every upstream Codex call to its `agy` match, lists the
copilot-plugin-cc fixes to carry over, and gives the tasks for tickets #3 to #9.

## Solution requirements

- Install the `agy` CLI (the owner does this) and record its version.
- Prove with live runs, on Windows first, that a review run cannot write a file, run a command or
  reach a URL, whatever the user's `settings.json` holds. Test a planted `settings.json` with
  `always-proceed` and broad allow rules, a repo-level settings file, and the `auto` default.
- Prove that a target repo's own `agy` hooks, plugins, MCP servers, skills and workflows do not run
  during a call (a hook can run before the first prompt), with a harmless repo hook as the test.
- Prove that `agy -p` does not hang on Windows when started from Node with no console, or choose
  a transport that does not hang (for example `agy acp`).
- Compare print mode (`json` / `stream-json`) and ACP on every Principle III point.
- Find how to read the CLI version, the sign-in state and a refused tool from the output.
- Decide whether `transfer` can be ported.
- Map every Codex call site in upstream `plugins/codex/` and the root files to its `agy` match, or
  a reason to drop it. Use copilot-plugin-cc `.specify/specs/005-copilot-plugin-port/` as a guide
  for ideas. Do not copy its decisions without checking them for `agy`.
- List the copilot-plugin-cc fixes since v1.0.0 that apply to shared code (for example the
  junction check in `git.mjs` and the job-state locks), with their copilot PRs.
- Ideas only from yuting0624/antigravity-for-claude-code. No code copied (Principle II).
- Write `spec.md`, `research.md`, `call-site-map.md`, `plan.md` (with the Constitution Check),
  `data-model.md`, `contracts/`, `quickstart.md` and `tasks.md`.
- No plugin code.

## Acceptance criteria

- [ ] `research.md` compares print mode and ACP on every Principle III point, with docs and live
      runs as evidence, and records the owner's decision.
- [x] `research.md` records the read-only proof: each write, command and URL attempt, the settings
      used, and what the output showed.
- [x] `research.md` records whether `agy` runs headless on Windows from Node.
- [x] `call-site-map.md` covers every upstream file under `plugins/codex/` and the root files.
- [x] `plan.md` marks every constitution principle as met, with the planned proof.
- [x] `tasks.md` has one phase per ticket #3 to #9, each with failure-path test tasks and the
      closing `claude plugin validate .` and `node --test` checks.
- [x] `/speckit-analyze` finds no critical issue.

## Plan comparison

Codex and Copilot each wrote a blind plan from the issue alone. Neither could run `agy` (it was not
on their PATH), so both planned the live checks without results.

**Where they agree with Claude's plan:** all three put the work in
`.specify/specs/002-antigravity-plugin-port/` with no plugin code; run the live checks on Windows
from Node with no shell and a time limit; test a planted permissive `settings.json`, repo settings,
the `auto` default and a harmless repo hook; check the three sign-in routes and a refused tool with
exit 0; keep `transfer` only if `agy` documents a transcript import; list the copilot-plugin-cc
fixes by PR (Codex named #148, #154, #37 and #145); one phase per ticket #3 to #9 with failure-path
tests; `/speckit-analyze` with no critical issue.

**Where they differ:**

- Codex preferred stream JSON if it can prove the controls before the prompt is accepted. The live
  checks showed it can: with `--input-format stream-json`, the `init` event arrives before any
  prompt is sent (T9). Taken: the transport is print mode with stream-JSON input and output.
- Codex and Copilot planned to compare ACP live too. Claude did not run ACP live: its permission
  request methods are not documented, so Principle IV's fail-closed callback cannot be built on it,
  and the docs say ACP loads the same hooks. The comparison uses the docs for ACP (research.md §3).
- Copilot suggested leaving `README.md` alone. Claude updates one paragraph of it: the README says
  "Not decided yet ... Ticket #2 decides", which would be wrong after this ticket.
- Copilot suggested a separate data model for ACP events. Not needed once ACP was rejected.

**What the live checks added that no plan foresaw:** `plan` mode writes files; a repo's `.agents`
hooks and MCP servers run in print mode, also through `--add-dir` and from a parent folder up to the
repo root, with no documented off switch (T5, T6, T24). So reviews run in an empty folder with an
agent that has no tools and get their context in the prompt, and every run refuses when `agy`
customization files are in reach. A plugin-owned `agy` home turns off the user's settings, hooks and
agents.

Decisions made for the owner by the workflow-auto run, listed under "To verify" in its report: the
transport, the review design without tools, the refusal of tasks in repos with `.agents`, the
`--help` flag check in place of a version floor, and dropping `transfer` and `--effort`.

Spec: .specify/specs/002-antigravity-plugin-port/

***

**Comment** by `tmathura`, 2026-12-26T07:37:12Z, https://github.com/tmathura/antigravity-plugin-cc/issues/2#issuecomment-8087771246

Acceptance criteria left open:

- "`research.md` compares print mode and ACP on every Principle III point, with docs and live runs as evidence, and records the owner's decision": the comparison and the decision are there (PR #12). Print mode was tried live. ACP was compared from its docs only, with no live run, because the docs do not describe its permission requests.
