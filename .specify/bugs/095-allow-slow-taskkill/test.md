# Bug Verification: a slow taskkill is reported as a failed stop

- **Slug**: 095-allow-slow-taskkill
- **Tested**: 2026-12-26
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The bug does not reproduce. All 48 stops at the same time worked, and no program kept running. The full test suite
passed 5 times in a row. No check failed.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | a script that starts 48 idle programs and calls `terminateProcessTree` for all of them at the same time, run once | pass | 48 delivered, 0 failed, 0 still running |
| New / updated tests | part of each `npm test` run below | pass | the two new tests and the changed test passed in all 5 runs |
| Regression suite | `npm test`, 5 times, one after the other | pass | exit 0 each time, see below |
| Short suite | `npm run test:short` | pass | exit 0 |
| Install | `npm ci --include=dev` | pass | exit 0 |
| Type check | `npm run build` | pass | exit 0 |
| Versions | `npm run check-version` | pass | all match 1.0.4 |
| Plugin | `claude plugin validate .` | pass | exit 0 |

The full runs:

| Run | Exit code | Tests | Pass | Fail | Skipped |
|-----|-----------|-------|------|------|---------|
| 1 | 0 | 1135 | 1074 | 0 | 61 |
| 2 | 0 | 1135 | 1074 | 0 | 61 |
| 3 | 0 | 1135 | 1074 | 0 | 61 |
| 4 | 0 | 1135 | 1074 | 0 | 61 |
| 5 | 0 | 1135 | 1074 | 0 | 61 |

## Output Excerpts

The reproduction:

```
{"n":48,"delivered":48,"failed":0,"slowestMs":6801,"stillRunning":0}
```

## Residual Risks

- Checked on Windows 11 only, with Node 24.18.0 and 32 processors. macOS and Linux were not run here.
- The reproduction ran once. The slowest stop needed 6.8 s. The assessment measured up to 9.9 s with 64 at the same
  time, so the time changes from run to run.
- A computer that needs more than 12 s still gives the error.
- The release run comes after the merge and is not part of this check.

## Recommendation

Close the bug after the merge and the release run.
