---
kind: "issue"
number: 54
title: "Run speckit-analyze until it is clean, and stop to ask after three passes"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:32Z"
closed_at: "2026-12-26T02:32:30Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/54"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #54: Run speckit-analyze until it is clean, and stop to ask after three passes

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:32Z, https://github.com/tmathura/antigravity-plugin-cc/issues/54

## Problem

- No rule says how often to run `/speckit-analyze`. `REFERENCE.md:138-144` only lists it and says to run it again after a fix by hand.
- `docs/development.md:150` calls it optional, but the constitution (`:192`) says that it must run after a change to the spec.
- Nothing records a clean run, so a resume cannot tell whether it was done.

tmathura/copilot-plugin-cc#210 tracks this there.

## Expected behaviour

In the spec flow, `/speckit-analyze` runs until it reports no finding that must be fixed. After 3 passes that still report findings, or after a pass that changed nothing, the run asks. Under `workflow-auto` this is a hold.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Fix each finding by hand, or give the reason to leave it. A finding that was left with a reason does not count again.
- Record a clean run in the message of the commit that holds the spec, and point the resume table of #42 to it.
- Correct `docs/development.md:150`.
- Add the row to `workflow-auto`.
- Run after #51 (same table).

## Acceptance criteria

- [x] `REFERENCE.md` has the "until clean" rule and the stop rule.
- [x] `docs/development.md` and the constitution agree with it.
- [x] A resume can see that a clean run was done.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: one rule in `REFERENCE.md` with the passes, when a pass is clean, the stop after 3 passes or after a pass that changed nothing, and the record; short pointers from `workflow-manual`, both review loops and `docs/development.md`; one "Not done" row in `workflow-auto`; a finding stays open until it is fixed or left with a reason, also when a later pass does not name it.
- Different: where the record is. Codex: only in the commit that holds the spec. Copilot: in the plan comparison of the issue and in each such commit. Taken: both places, as Copilot says, because the planning ends before the first commit, so a resume could not see a record that is only in a commit.
- Dropped, from Codex and Copilot: a new constitution version. The constitution says already that `/speckit-analyze` must run after a spec change, and the new rule does not disagree.
- Dropped, from Copilot: tests that look for sentences in the workflow files. They break when the text is reworded, and prove no behaviour.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from Codex and Copilot: a stop writes down the findings that are still open, so that a later pass cannot lose them. Applied from Codex: the line is also taken out of the ticket draft; a resumed worktree gets its `.specify/feature.json` first. Rejected: Codex: a merge of `origin/main` that changes the spec folder: no other ticket changes this folder. Codex: run `npm test` and not `npm run test:short`: it is the same test run with a shorter report. loop ended: no finding changed a requirement or a contract
