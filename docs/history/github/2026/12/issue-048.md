---
kind: "issue"
number: 48
title: "State each spec fact in one file, with no operating steps in a spec"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:15Z"
closed_at: "2026-12-26T03:52:15Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/48"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #48: State each spec fact in one file, with no operating steps in a spec

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:15Z, https://github.com/tmathura/antigravity-plugin-cc/issues/48

## Problem

- When a decision changes, the rules say to copy it into up to seven files of the spec folder (`.specify/memory/constitution.md:186-190`, `docs/development.md:251-256`). Each copy can go stale, and reviews then find the copies one at a time. The constitution says so itself (`:196-197`).
- `docs/conventions.md:63` ("Each fact lives in one file") covers only the docs.
- No rule keeps operating steps out of a spec.

tmathura/copilot-plugin-cc#201 did this there.

## Expected behaviour

- Each fact of a spec is in one file. The other files link to it or give its id.
- Operating steps are in `docs/operations.md`, not in a spec.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- The dated record of a changed decision (`research.md`, and "Clarifications" in `spec.md`) is the record, not a copy. Keep it.
- A copy that a `/speckit-*` skill needs is allowed, such as a field limit in a task or the test commands in `quickstart.md`.
- The sweep replaces a copy of a changed fact with a link.
- The docs check of Step 7 reports a repeated fact and an operating step, and says where each one belongs. The generated review page does not count.
- Change the constitution, raise its version (MINOR), and make `docs/development.md` and `docs/conventions.md` link to the rule.
- Do not edit the spec folder of a merged feature.
- Run after #35.

## Acceptance criteria

- [x] The constitution holds the rule, and the two docs match it.
- [x] The sweep says to replace a copy with a link and to keep the dated record.
- [x] The docs check names both cases.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: the constitution says that each fact of a spec is stated in one file and that the others link to it or give its id, with the dated record and a copy that a skill needs as the two exceptions; operating steps are in `docs/operations.md`; the version goes from 2.1.0 to 2.2.0; the sweep replaces a copy with a link; the docs check of Step 7 compares with the whole spec folder and names both cases; merged spec folders do not change.
- From Codex: the docs check also reports an allowed copy that still has an old value, and says which file it must follow. The setup and test commands in `quickstart.md` that prove the feature are no operating steps.
- Different: Codex starts from the longer text of copilot-plugin-cc, Claude and Copilot from the short one of claude-runway. Taken: the short one, with the points above.
- Dropped, from Copilot: a test that looks for the words of the docs check. It breaks when the text is reworded, and proves no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied: Codex: an old value in any copy is a finding, not only in an allowed one, and `docs/development.md` links to the rule. Copilot: the rule is about each fact, with the four kinds as examples. Rejected: Codex, Copilot: run `npm test` and not `npm run test:short`: it is the same test run with a shorter report. Copilot: name #35 as a condition: it is merged. loop ended: no finding changed a requirement or a contract
