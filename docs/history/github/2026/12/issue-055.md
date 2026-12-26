---
kind: "issue"
number: 55
title: "Read the ticket's planning folder at session start and after a summary"
state: "closed"
state_reason: "completed"
labels: ["enhancement"]
author: "tmathura"
created_at: "2026-12-23T21:37:35Z"
closed_at: "2026-12-26T07:05:41Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/55"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #55: Read the ticket's planning folder at session start and after a summary

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-23T21:37:35Z, https://github.com/tmathura/antigravity-plugin-cc/issues/55

## Problem

- The constitution says that every session reads the spec folder of the feature first (`.specify/memory/constitution.md:179`), but no step and no hook does it. After a summary, the hook in `.claude/settings.json` names only the skill files and the scratchpad files.
- So a session can go on with only what the summary says about `spec.md` and `tasks.md`.

tmathura/copilot-plugin-cc#209 tracks this there.

## Expected behaviour

On a ticket branch, the session reads the ticket's planning folder at its start and after each summary, and says in one line what it read. A branch with no planning folder reads nothing more.

## Solution requirements

- Planning: Claude plan mode. No file under `plugins/antigravity/` changes, so this is not a release.
- The file and line numbers are those of commit `ec51735`. Earlier tickets can move the text, so find it by its section.
- Read the sister repo's version first, where there is one, and translate it. Keep what this repo changed for `agy`.
- For a bug: `assessment.md` and `fix.md`. For a spec: `spec.md`, and in `tasks.md` the open tasks and the task in work.
- Keep it cheap. `spec.md` and `tasks.md` of the port are 158 KB together, about 40,000 tokens. For a file over 25 KB, read its headings and the sections that the current step needs. The constitution text must allow this, so change it and raise its version if needed.
- Find the folder from the folder line of the issue, or from the number in the branch name.
- Add the rule to the hook text and to `tests/shared-settings.test.mjs`.
- `CLAUDE.md`: a short "Session start" part, and the sentence that a spec describes the change while the code shows how things work now.
- Run after #48 (both can change the constitution).

## Acceptance criteria

- [x] The hook text names the planning folder, and the test checks it.
- [x] `CLAUDE.md` has the rule and the sentence.
- [x] The rule limits what is read of a large file.
- [x] `npm test`, `npm run build`, `npm run check-version` and `claude plugin validate .` pass.


## Plan comparison

- All three (Codex, Copilot, Claude) agree: the rule is a short "Session start" part in `CLAUDE.md`; the folder comes from the folder line of the issue or from the number in the branch name; a bug reads `assessment.md` and `fix.md`, a spec reads `spec.md` and the open tasks; a file over 25 KB is read by its headings and the needed sections; no folder means no extra reading; the text of the compact hook and its test change; the constitution goes up by a MINOR; no script and no new hook.
- Codex and Claude: the hook text points to the rule in `CLAUDE.md`, and stands before the sentence that stops a session with no workflow. Copilot repeats the whole rule in the hook. Dropped, because two copies can differ later.
- From Codex: the constitution text names bug folders too. The proof uses both ways to find the folder.
- Plan review: 1 round, last result Codex needs-attention, Copilot needs-attention. Applied from both: early in a ticket some planning files are not there yet, so the session reads the ones that exist. Applied from Codex: the order after #48 is in the plan; the proof uses a real fresh session. Rejected: none. loop ended: no finding changed a requirement or a contract
