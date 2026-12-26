# Bug Verification: a live process counts as gone when Windows misses its pipe

- **Slug**: 101-missed-pipe-live-process
- **Tested**: 2026-12-26
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The fault in the list happened again, with the fix in place. In two script runs, the first list missed a real
pipe 22 times. The second look found it each time, so no live process counted as gone. No regression was found.

After a review round, one test changed: the held-child test. The plugin code did not change. The five runs in a
row and the earlier script run were before that change. One full run came after it.

## Checks Performed

On Windows 11, Node 24.18.0.

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix), after the test change | `npm run test:short`, plus a script that makes real pipes for 200 seconds and asks `isKnownReuse` at once | pass | 13300 pipes, 3 needed the second look, 0 wrongly gone. Suite exit 0. |
| Reproduction (post-fix), before the test change | The same | pass | 13399 pipes, 19 needed the second look, 0 wrongly gone. Suite exit 0. |
| New tests | `node --test --test-name-pattern "first list misses\|second look at the pipes\|two lists miss" tests/process.test.mjs` | pass | After the change: 4 passed, 0 failed, 0 skipped. |
| Regression suite, before the test change | `npm run test:short`, five runs in a row | pass | Exit 0 in all five runs. |
| Install | `npm ci --include=dev` | pass | Exit 0, after the change. |
| Type check | `npm run build` | pass | Exit 0, after the change. |
| Versions | `npm run check-version` | pass | All match 1.0.2, after the change. |
| Plugin | `claude plugin validate .` | pass | Exit 0, after the change. |

## Output Excerpts

- Script, after the change: `{"pipes":13300,"neededSecondLook":3,"wronglyGone":0}`
- Script, before the change: `{"pipes":13399,"neededSecondLook":19,"wronglyGone":0}`
- New tests: `pass 4`, `fail 0`, `skipped 0`.
- Versions: `All version metadata matches 1.0.2.`
- Plugin: `Validation passed`.

## What the Numbers Show

- A real first list missed a live pipe 3 times in 13300 new pipes, and 19 times in 13399 in the run before.
- The second list had the pipe in all 22 cases.

## What They Do Not Show

- They do not show that two lists can never both miss a pipe. Such a pipe still counts as gone.
- The script asked only about new pipes, and only through `isKnownReuse`. It did not run a real cancel or a
  real end of a session. The new tests cover the stop path with replaced lists.
- These were two runs of 200 seconds on one computer. How often the first list misses changes a lot between
  runs.

## Residual Risks

- The assessment names five full `npm test` runs. The runs here used `npm run test:short`. It runs the same
  test files with a shorter report.
- Only one full run came after the test change.
- The release run comes after the merge.

## Recommendation

Go on with the pull request. Do the release run after the merge.
