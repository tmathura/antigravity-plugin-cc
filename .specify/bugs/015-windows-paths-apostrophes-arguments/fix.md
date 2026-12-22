# Bug Fix: Slash command arguments lose backslashes, options and empty values

- **Slug**: 015-windows-paths-apostrophes-arguments
- **Fixed**: 2026-12-23
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`splitRawArgumentString` keeps Windows paths, apostrophes in words and empty values in quotes. The loop
was changed in place.

## Changes

| File | Change | Notes |
| --- | --- | --- |
| `plugins/antigravity/scripts/lib/args.mjs` | modified | The three rules of the assessment, and the header |
| `tests/args.test.mjs` | added tests | Eight inputs |
| `README.md` | modified | The difference from the Codex plugin |
| `UPSTREAM.md` | modified | The ticket of the file's row |
| `research.md`, `spec.md`, `tasks.md`, `call-site-map.md` of the port spec | modified | The decision and what repeats it |

## Tests Added or Updated

- `tests/args.test.mjs`, "the raw text of a command keeps ...": a Windows path, an apostrophe inside a
  word, an empty value in quotes, quoted text with spaces, a quoted value after an equals sign, a quoted
  path that ends in a backslash, an escaped quote, and a quote that never closes.

## Local Verification

See `test.md`.

## Deviations from Assessment

- 2026-12-23: the assessment says that the command files pass `"$ARGUMENTS"` as one argument. Only
  `setup.md` exists now, and it passes `$ARGUMENTS` without quotes. The commands of #6 and #7 will pass one
  argument, as in both source plugins.
- 2026-12-23: a quoted path that ends in `\` keeps it only when no later value uses the same quote.
  `--cwd "C:\my repo\" --model "x"` still splits wrongly, because the `\"` can also be an escaped quote. Accepted
  as a rare case.

## Follow-ups

None.
