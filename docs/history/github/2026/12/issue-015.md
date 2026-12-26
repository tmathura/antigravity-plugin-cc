---
kind: "issue"
number: 15
title: "Keep Windows paths, apostrophes and empty values in slash command arguments"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-22T15:12:50Z"
closed_at: "2026-12-22T23:46:49Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/15"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #15: Keep Windows paths, apostrophes and empty values in slash command arguments

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-22T15:12:50Z, https://github.com/tmathura/antigravity-plugin-cc/issues/15

## Problem

`splitRawArgumentString` in `plugins/antigravity/scripts/lib/args.mjs` splits the text after a slash command into arguments. It damages three kinds of input:

| Input | Result now |
| --- | --- |
| `--cwd C:\Users\me\repo --json` | `--cwd`, `C:Usersmerepo`, `--json` |
| `fix the user's login --background` | `fix`, `the`, `users login --background` |
| `--model "" --json` | `--model`, `--json` |

So a Windows path loses its backslashes, an apostrophe hides each option after it, and an empty value in quotes disappears. The code is copied from codex-plugin-cc at commit `db52e28f4d9ded852ab3942cea316258ae4ef346`. No command uses it yet; the commands of #5, #6 and #7 will.

## Expected behaviour

The three inputs above give the arguments that the user typed.

## Solution requirements

- Keep the backslashes of a Windows path.
- Read an apostrophe inside a word as a normal character.
- Keep an empty value in quotes as an empty argument.
- Keep quoted text with spaces as one argument, as now.
- Record the difference from upstream in the README, the header of `args.mjs` and the spec's research.md section 7.

## Acceptance criteria

- [x] Tests cover the three inputs in the table.
- [x] Tests cover quoted text with spaces, and an escaped quote.
- [x] `npm test` and `claude plugin validate .` pass.


## Plan comparison

- **Agreed (Claude, Codex, Copilot):** the splitter escapes with each backslash, opens quoted text at each quote, and drops empty words. Fix these three rules, add tests to `tests/args.test.mjs`, and record the difference in the README, the header of `args.mjs` and research.md section 7.
- **Different:** Claude first planned one regular expression. Codex and Copilot change the existing loop in place.
- **Taken from them:** the change in place. It is easier to read and stays closer to upstream.
- **Added by Claude:** a quote that never closes is a normal character, so it cannot hide the options after it.
- Codex could not read the code in this run, so its plan is based on the issue text only.

Bug notes: .specify/bugs/015-windows-paths-apostrophes-arguments/
