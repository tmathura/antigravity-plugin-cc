---
kind: "issue"
number: 29
title: "Print short test output in the ticket workflow"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:36:21Z"
closed_at: "2026-12-24T01:15:35Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/29"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #29: Print short test output in the ticket workflow

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:36:21Z, https://github.com/tmathura/antigravity-plugin-cc/issues/29

## Problem

- The workflow runs `npm test` in Step 5 and again in each review round (`.claude/skills/workflow-common/REFERENCE.md:124`). Node's default reporter prints at least one line for each test, and all of it goes into the session's context.
- With `--test-reporter=dot`, the 24 test files printed about 1 KB in total (measured on 2026-12-23, each file run by itself, all passed).
- The full run is slow on Windows. The two slowest files, `git.test.mjs` and `antigravity.test.mjs`, took 173 s and 165 s. So a run can pass the 120 s default limit of a Bash call.

tmathura/copilot-plugin-cc#200 did this there, with a script named `test:short`.

## Expected behaviour

- The workflow's test command prints only progress and the failures.
- A failing test still shows its name, its assertion text and its place.
- CI, and a person who runs `npm test`, keep the full output.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- Add the `package.json` script `test:short`: `node --test --test-reporter=dot tests/*.test.mjs`.
- Test row of "Commands": `npm run test:short` and `npm run check-version`. When the short output does not show the cause of a failure, run `npm test`.
- Say in the same row that the call needs a longer time limit than the default.
- `docs/development.md:43-45` keeps `npm test` for a person, and points to the table for the workflow.
- Do not change a test, and do not leave one out.

## Acceptance criteria

- [x] A passing `npm run test:short` prints less than 2 KB. The PR body gives the size of both outputs.
- [x] A test made to fail shows its name, its assertion text and its place. The PR body shows it.
- [x] CI still runs `npm test`.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

Blind plans: Codex gave one. Copilot gave none: both calls stopped when it started the tool `rg`, which a read-only run does not allow (tmathura/copilot-plugin-cc#215).

- **Agreed:** the same three files change: the script `test:short` in `package.json`, the Test row of "Commands" in `REFERENCE.md`, and one sentence in `docs/development.md`, step 5. CI and all tests stay as they are, and there is no release.
- **Taken from Codex:** the row names a time limit, 600000 ms, and gives the full run the same limit.
- **Different:** nothing that needs a decision.

Plan review (Codex and Copilot, 1 round). Confirmed and added to the plan:

- Codex and Copilot: a run with the known failure of #62 does not count. Both test commands must exit 0 on the branch, or this ticket waits.
- Codex: also check a test file that crashes when it loads, and put both sizes and the output of the failing test in the PR body.

loop ended: no finding changed a requirement or a contract
