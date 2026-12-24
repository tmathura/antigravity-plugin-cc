# Bug Verification: SessionEnd stops run out of time, and a stored pid is trusted after its process ended

- **Slug**: 062-process-tests-pass-windows
- **Tested**: 2026-12-24
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The SessionEnd test that failed in 3 of 3 full runs on `main` passed in 6 of 6 full runs with the fix. Cancel
and the SessionEnd cleanup no longer stop a program that only has a job's old pid. No other test failed.

## Checks Performed

All on Windows 11, Node 24.18.0, the computer of the measurements in the assessment.

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction of cause 1 (post-fix) | `npm test`, five runs in a row | pass | 5 of 5 passed: 897 tests, 834 passed, 0 failed, 63 skipped in each (218 to 255 s). On `main`, the SessionEnd test failed in 3 of 3 such runs. |
| Reproduction of cause 2 (post-fix) | The script of the assessment: a job record with the pid of another program, then `cancelJob`, then `cleanupSessionJobs` | pass | The other program was still alive after each. On `main`, each one stopped it. |
| Reproduction of cause 3 (post-fix) | The gate test and the print-mode tests in the six full runs | pass | Each failed once in many runs on `main`, so the runs alone are no proof. The proof is in the code: the tests no longer read a bare pid. |
| New and updated tests | `node --test --test-reporter=dot tests/<name>.test.mjs` for `process`, `state`, `render`, `print-mode`, `runtime-gate`, `runtime-jobs`, `runtime-session`, `tracked-jobs` | pass | Each file alone. |
| Regression suite | `npm run test:short`, on the final files | pass | Exit 0 after 214 s, no failed test. |
| Install | `npm ci --include=dev` | pass | 0 vulnerabilities. |
| Type check | `npm run build` | pass | `tsc` printed nothing. |
| Versions | `npm run check-version` | pass | "All version metadata matches 1.0.1." |
| Plugin validation | `claude plugin validate .` | pass | "Validation passed". |
| macOS | none | not-run | No macOS computer here, and the macOS CI job is paused (#26). The macOS code paths run in the tests with stand-ins. |
| Linux | none locally | not-run | CI runs the suite on Ubuntu. |

## Output Excerpts

The five full runs, each line from one run:

```
ℹ tests 897 ℹ pass 834 ℹ fail 0 ℹ skipped 63
ℹ tests 897 ℹ pass 834 ℹ fail 0 ℹ skipped 63
ℹ tests 897 ℹ pass 834 ℹ fail 0 ℹ skipped 63
ℹ tests 897 ℹ pass 834 ℹ fail 0 ℹ skipped 63
ℹ tests 897 ℹ pass 834 ℹ fail 0 ℹ skipped 63
```

The script of cause 2, with the fix:

```
cancel: the other program (pid 88540, started after the job's last save) is still alive
SessionEnd: the other program (pid 86872, started after the job's last save) is still alive
```

The same script on `main` at `2ec454a`:

```
cancel: the other program (pid 91824, started after the job's last save) is STOPPED
SessionEnd: the other program (pid 93024, started after the job's last save) is STOPPED
```

## Residual Risks

- The five runs were made before the last wording change in `README.md`, `docs/architecture.md` and
  `docs/operations.md`. The sixth full run was made after it.
- macOS was not run.
- Other tests still wait until a bare pid is gone. A long-running process that gets such a pid can still fail
  one of them. None failed in these runs or in the runs that the issue lists.
- Between the check of a pid and its stop, the pid can still change hands. That time is the start of one
  `taskkill`.

## Recommendation

Close the bug. The measured failure is gone in six full runs, and the pid defect no longer reproduces.
