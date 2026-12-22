# Bug Assessment: Slash command arguments lose backslashes, options and empty values

- **Slug**: 015-windows-paths-apostrophes-arguments
- **Created**: 2026-12-23
- **Source**: pasted text (issue #15)
- **Verdict**: valid
- **Severity**: medium. Wrong arguments on Windows and with ordinary text. No data is lost, and nothing is released yet.

## Report (summarized)

`splitRawArgumentString` splits the text after a slash command into arguments. It damages three kinds
of input:

| Input | Result now |
| --- | --- |
| `--cwd C:\Users\me\repo --json` | `--cwd`, `C:Usersmerepo`, `--json` |
| `fix the user's login --background` | `fix`, `the`, `users login --background` |
| `--model "" --json` | `--model`, `--json` |

## Symptom

A Windows path loses its backslashes, an apostrophe hides each option after it, and an empty value in
quotes disappears. The user expects the arguments as typed.

## Reproduction

1. Import `splitRawArgumentString` from `plugins/antigravity/scripts/lib/args.mjs`.
2. Call it with each input in the table.
3. Compare the result with the table.

## Suspected Code Paths

- `plugins/antigravity/scripts/lib/args.mjs:80`, `splitRawArgumentString()`: the splitter.
- `plugins/antigravity/scripts/antigravity-companion.mjs:48`, `normalizeArgv()`: the only caller. It
  splits only when the companion gets exactly one argument, as `"$ARGUMENTS"` in the command files
  gives it.

## Root Cause Hypothesis

Confidence: high. The splitter has three wrong rules. Each `\` escapes the next character. Each `'` or
`"` opens quoted text, also inside a word. A token is kept only when it is not empty.

## Proposed Remediation

**Preferred**: change the existing loop in place.

- A `\` escapes only a quote character after it. Every other `\` stays, also `\\` at the start of a
  network path. Inside quoted text, the last quote of that kind always ends the text, so a path such as
  `"C:\my repo\"` keeps its last `\` (found by Codex and Copilot in the plan review).
- A quote opens quoted text only at the start of a word or directly after `=`
  (`--cwd="C:\my repo"`), and only when the same quote comes again later. Any other quote is a normal
  character.
- The loop knows whether a word has started, so `""` gives an empty argument.

**Alternatives**:

- One regular expression for a whole token: shorter, but harder to read and further from upstream.
- Stop splitting after the last option and keep the rest as one text (copilot-plugin-cc#111): this
  changes how the commands read their text, which #15 does not ask for.

copilot-plugin-cc (issue #111) and codex-plugin-cc (issue #512, PR #816) have the same open defect. PR
#816 is not merged, so none of its code is copied.

**Files likely to change**:

- `plugins/antigravity/scripts/lib/args.mjs`
- `tests/args.test.mjs`
- `README.md`, `UPSTREAM.md`, and `research.md`, `spec.md`, `tasks.md` and `call-site-map.md` of the
  port spec

**Tests to add or update**:

- The three inputs of the report.
- Quoted text with spaces, also after `=`, and an escaped quote.
- A quoted path that ends in `\`, with an option after it.
- A quote at the start of a word that never closes does not hide the options after it.

## Risks & Considerations

- A `\` before a space no longer joins two words. A Windows folder path can end in `\`, so that `\`
  must stay. Quotes still join words. Codex asked to keep both this and the next point; rejected for this
  reason.
- A quote inside a word, such as `a"b c"`, no longer joins words.
- Text such as a focus text still loses its outer quotes, as now.
- The shell reads the command line before the companion does. That is not part of this ticket.

## Open Questions

None.

## Constitution Check

| Principle | Result | Proof or reason |
| --- | --- | --- |
| I. Upstream parity | Met | The function keeps its name, place and loop. The difference (correctness, platform support) goes in the README. |
| II. Only reviewed code | Met | Written in this repo. No dependency. |
| III. Documented `agy` interfaces only | Not relevant | No `agy` call changes. |
| IV. Safe by default | Met | No permission changes. An apostrophe no longer hides an option such as `--base`. |
| V. Cross-platform | Met | This fixes Windows paths. The code has no platform check, so it gives the same result everywhere. |
| VI. Tested, including failure paths | Met | The tests above, with `npm test` on three systems in CI. |
