# Bug Verification: the session hook writes its variables again at each start

- **Slug**: 106-write-session-variables-once
- **Tested**: 2026-12-26
- **Assessment**: ./assessment.md
- **Fix**: ./fix.md
- **Result**: verified

## Summary

The bug does not reproduce. After 17 starts the file holds each variable once, and the other lines are kept. No
check failed.

## Checks Performed

| Check | Command / Action | Result | Notes |
|-------|------------------|--------|-------|
| Reproduction (post-fix) | a script that runs the real hook 17 times with one env file, then once with a new session id, and lets a shell read the file | pass | 171 bytes after 1 and after 17 starts |
| New / updated tests | `node --test tests/runtime-session.test.mjs`, with the `sh` of Git on the `PATH` | pass | 14 passed, 0 failed, 0 skipped. The shell part ran |
| Regression suite | `npm run test:short` | pass | exit 0 |
| Install | `npm ci --include=dev` | pass | exit 0 |
| Type check | `npm run build` | pass | exit 0 |
| Versions | `npm run check-version` | pass | all match 1.0.3 |
| Plugin | `claude plugin validate .` | pass | exit 0 |

## Output Excerpts

The reproduction:

```
1 start   {"bytes":171,"session":1,"data":1,"otherKept":true}
17 starts {"bytes":171,"session":1,"data":1,"otherKept":true}
new id    {"bytes":171,"session":1,"data":1,"otherKept":true}
a shell reads: b one | files: env.sh
```

The session tests:

```
tests 14
pass 14
fail 0
skipped 0
```

## Residual Risks

- Checked on Windows only. macOS and Linux were not run here.
- The hook was run by a script, not by a live Claude Code session with this version of the plugin.
- The release run comes after the merge and is not part of this check.

## Recommendation

Close the bug after the merge and the release run.
