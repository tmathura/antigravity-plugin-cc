# Bug Verification: Slash command arguments lose backslashes, options and empty values

- **Slug**: 015-windows-paths-apostrophes-arguments
- **Tested**: 2026-12-23
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The three inputs of the report give the arguments as typed. No other test broke.

## Checks Performed

| Check | Command / Action | Result | Notes |
| --- | --- | --- | --- |
| Reproduction | The three inputs through the function of `main` and of this branch | pass | `main` gives the wrong results of the report, this branch the right ones |
| Real command | `setup` with the one argument `--json --enable-review-gate --cwd "<path>\My Repo\"` on Windows | pass | The gate was set for the right folder |
| New tests | `node --test tests/args.test.mjs` | pass | 11 pass, 0 fail |
| Regression suite | `npm test` on Windows, and on Linux in Docker | pass | Windows 705 pass, Linux 738 pass, 0 fail |
| Type check | `npm run build` | pass | |
| Versions and plugin | `npm run check-version`, `claude plugin validate .` | pass | |

## Residual Risks

- A quoted path that ends in `\`, with a later value in the same quotes, splits wrongly (see `fix.md`).
- No slash command passes its text as one argument yet. The commands of #6 and #7 will.
- The shell reads the command line before the companion does. It can still change quotes or
  backslashes in it.

## Recommendation

Close the bug.
