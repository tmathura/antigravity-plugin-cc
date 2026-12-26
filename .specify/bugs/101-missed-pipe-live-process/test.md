# Bug Verification: a live process counts as gone when Windows misses its pipe

- **Slug**: 101-missed-pipe-live-process
- **Tested**: 2026-12-26
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The fault in the list happened again, with the fix in place. The first list missed a real pipe 19 times. The
second look found it each time, so no live process counted as gone. No regression was found.

## Checks Performed

On Windows 11, Node 24.18.0.

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | `npm run test:short`, plus a script that makes real pipes for 200 seconds and asks `isKnownReuse` at once | pass | 13399 pipes, 19 needed the second look, 0 wrongly gone. Suite exit 0. |
| New tests | `node --test --test-name-pattern "first list misses\|second look at the pipes\|two lists miss" tests/process.test.mjs` | pass | 4 passed, 0 failed, 0 skipped. |
| Regression suite | `npm run test:short`, five runs in a row, then one with the script | pass | Exit 0 in all six runs. |
| Install | `npm ci --include=dev` | pass | Exit 0. |
| Type check | `npm run build` | pass | Exit 0. |
| Versions | `npm run check-version` | pass | All match 1.0.2. |
| Plugin | `claude plugin validate .` | pass | Exit 0. |

## Output Excerpts

- Reproduction: `{"pipes":13399,"neededSecondLook":19,"wronglyGone":0}`
- New tests: `pass 4`, `fail 0`, `skipped 0`.
- Versions: `All version metadata matches 1.0.2.`
- Plugin: `Validation passed`.

## What the Numbers Show

- A real first list missed a live pipe 19 times in 13399 looks at a new pipe.
- The second list had the pipe in all 19 cases.

## What They Do Not Show

- They do not show that two lists can never both miss a pipe. Such a pipe still counts as gone.
- The script asked only about new pipes, and only through `isKnownReuse`. It did not run a real cancel or a
  real end of a session. The new tests cover the stop path with replaced lists.
- It was one run of 200 seconds on one computer.

## Residual Risks

- The assessment names five full `npm test` runs. The runs here used `npm run test:short`. It runs the same
  test files with a shorter report.
- The release run comes after the merge.

## Recommendation

Go on with the pull request. Do the release run after the merge.
