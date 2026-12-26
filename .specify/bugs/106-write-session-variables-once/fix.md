# Bug Fix: the session hook writes its variables again at each start

- **Slug**: 106-write-session-variables-once
- **Fixed**: 2026-12-26
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`appendEnvVar` now reads the env file first. It takes out the older exports of the variable that the hook wrote,
and adds the new one at the end. When the file has exactly one, with the present value, it writes nothing.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `plugins/antigravity/scripts/session-lifecycle-hook.mjs` | modified | `appendEnvVar`, the import of `writeFileAtomic`, and one sentence in the header. |
| `tests/runtime-session.test.mjs` | added tests | Three tests and two small helpers. |
| `README.md` | modified | One line in "Differences from the Codex plugin". |

The main session does the version and the CHANGELOG in the same PR.

## Tests Added or Updated

All in `tests/runtime-session.test.mjs`. No existing test changed.

- "SessionStart writes each variable once, and does not write the file again when nothing changed": four starts give
  one line for each variable, and the modified time stays the same after the first start.
- "SessionStart replaces all older copies of its variables, and keeps the lines of other programs": the values have
  quotes, line breaks and `$` signs. A shell then reads the new values. That part is skipped when there is no `sh` on
  the `PATH`.
- "SessionStart gives an error and keeps the old file when the new one cannot take its place": the rename fails, the
  hook ends with exit 1, the file has its old text, and no temporary file is left.

## Local Verification

On Windows 11, Node 24.18.0, with the `sh` of Git on the `PATH`.

Before the fix, this command gave exit 1, with all three tests failed:

```
node --test --test-name-pattern="SessionStart (writes each|replaces all|gives an error)" tests/runtime-session.test.mjs
```

- First test: `Expected values to be strictly equal`. The file had four copies of each variable, not one.
- Second test: the same message. The three old copies of each variable were still in the file.
- Third test: `0 !== 1`. The hook only added lines, so it did no rename and ended with exit 0.

After the fix:

- `node --test --test-name-pattern="SessionStart" tests/runtime-session.test.mjs`: 5 passed, 0 failed, 0 skipped. This
  count has the shell part as a test of its own.
- `node --test tests/runtime-session.test.mjs`: 14 passed, 0 failed, 0 skipped.
- `npm run build` and `git diff --check`: exit 0.
- The reproduction of the assessment: 171 bytes after one start, and 171 bytes after 17 starts, with one copy of each
  variable. After a start with a new session id, a shell reads the new id and the value of the other program.

The full test suite was not run in this step.

## Deviations from Assessment

None.

## Follow-ups

- `copilot-plugin-cc` has the same fault.
