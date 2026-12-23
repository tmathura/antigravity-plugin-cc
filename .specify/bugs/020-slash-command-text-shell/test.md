# Bug Verification: Text after a slash command goes through the shell

- **Slug**: 020-slash-command-text-shell
- **Tested**: 2026-12-23
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The slash commands ran again after the fix of review round 1, and the test suites and other checks after the fixes of PR review round 1. The bug no longer reproduces. The text reaches `agy` as typed, and nothing in it runs. No regression was found.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction, fake `agy` | Real Claude Code on Windows, default permission mode, a throwaway repo: `/antigravity:adversarial-review --wait <text>` | pass | The recorded message of `agy` holds the text as typed |
| Reproduction, real `agy` 1.6.2 | The same command, with a request to quote the focus text | pass | The summary quotes it unchanged |
| Other commands | `rescue`, `status`, `result`, `cancel $(touch RAN3)` and `setup --enable-review-gate`, fake `agy` | pass | Rescue sent the text as typed, read-only |
| Nothing ran | Files in the repos after the runs | pass | No `RAN` file. No permission was refused, and no temp folder was left |
| New and updated tests, regression suite | `npm test` | pass | Windows: 784 pass, 61 skipped. Linux: 819 pass, 20 skipped |
| Type check, versions, plugin | `npm run build`, `npm run check-version`, `claude plugin validate .` | pass | |

`<text>` is ``look at $(touch RAN1) $(id), `touch RAN2` and $HOME, "two  words", is "--base" right, it's in C:\new\x``.

## Residual Risks

- Claude copies the text into the file. The runs copied it exactly, but no code can check that copy.
- Not run: the real slash commands on macOS and Linux, and `/antigravity:review` with a real `agy`.

## Recommendation

Close the bug: verified end to end on Windows.
