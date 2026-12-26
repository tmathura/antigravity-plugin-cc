# Bug Fix: a slow taskkill is reported as a failed stop

- **Slug**: 095-allow-slow-taskkill
- **Fixed**: 2026-12-26
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`TASKKILL_TIMEOUT_MS` is now 12000, not 5000. A healthy `taskkill` on a busy computer gets the time that it needs, and
one that hangs still ends at a limit.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `plugins/antigravity/scripts/lib/process.mjs` | modified | The number, and a comment that says why it is not longer. |
| `tests/process.test.mjs` | added and changed tests | Two new tests with one small stand-in, and one changed test. |
| `README.md` | modified | One sentence in "Differences from the Codex plugin". |
| `docs/operations.md` | modified | "Cancel" names the time on macOS and Linux, and the time on Windows. |

`plugins/antigravity/CHANGELOG.md` has the entry of 1.0.4, and `npm run bump-version -- 1.0.4` set the version in its four
files.

## Tests Added or Updated

All in `tests/process.test.mjs`. No new test waits: the stand-in compares the time that `taskkill` needs with its limit.

- New: "terminateProcessTree on Windows counts a taskkill that needs 10 s as a stop".
- New: "terminateProcessTree on Windows rejects when taskkill never ends and the process still runs": the error has the
  code `ETIMEDOUT` and names 12000 ms.
- Changed, as the assessment says: "terminateProcessTree on Windows gives taskkill the time to its deadline, or 12 s
  without one". It checked 5 s before. Its part on the deadline is the same.

## Local Verification

On Windows 11, Node 24.18.0, with this command:

```
node --test tests/process.test.mjs
```

Before the fix it gave exit 1: 65 tests passed, 6 were skipped, and these 3 failed:

- The 10 s test: `taskkill /PID 1234 /T /F did not end within 5000 ms.`
- The test of a `taskkill` that never ends: the error named 5000 ms, not 12000 ms.
- The changed test: the limits were `[5000, 5000]`, not `[12000, 12000]`.

After the fix it gave exit 0: 68 tests passed, 6 were skipped, and none failed. The skipped tests are not for Windows.

The full test suite and the reproduction with the real `taskkill` were not run in this step. The main session runs them.

## Deviations from Assessment

None.

## Follow-ups

- `copilot-plugin-cc` has the same limit in the same function.
