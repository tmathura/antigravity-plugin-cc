# Bug Verification: Locked files of a removed job stay on disk

- **Slug**: 016-locked-files-removed-job
- **Tested**: 2026-12-23
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The bug no longer reproduces: a file that was locked is deleted by the next update after the lock ends. No
regression was found.

## Checks Performed

| Check | Command / Action | Result | Notes |
| --- | --- | --- | --- |
| Reproduction | On Windows, another program holds the log of a removed job open with no sharing. Two updates run, the program closes the log, and one more update runs | pass | The old code leaves the log on disk. The new code deletes it |
| New tests, regression suite | `npm test` | pass | Windows: 787 pass, 61 skipped. Linux: 822 pass, 20 skipped |
| New tests on the old code | `node --test tests/state.test.mjs` | fail, as expected | The test of the locked files fails |
| Type check | `npm run build` | pass | |
| Versions and plugin | `npm run check-version`, `claude plugin validate .` | pass | |

## Residual Risks

- Not run: macOS.

## Recommendation

Close the bug.
