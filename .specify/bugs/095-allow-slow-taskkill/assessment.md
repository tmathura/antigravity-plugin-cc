# Bug Assessment: a slow taskkill is reported as a failed stop

- **Slug**: 095-allow-slow-taskkill
- **Created**: 2026-12-26
- **Source**: pasted text (issue #95, which has no comments)
- **Verdict**: valid
- **Severity**: medium. It needs a very busy Windows computer, but then a process that the plugin must stop goes on.

## Report (summarized)

On Windows the plugin stops a process with `taskkill`, and gives it 5000 ms. On a busy computer a healthy `taskkill`
can need longer. The plugin then ends `taskkill` and reports a failed stop, although the stop would have worked. Two
full test runs failed on 2026-12-25 with `taskkill /PID <pid> /T /F did not end within 5000 ms.`

## Symptom

A stop on a busy computer fails after 5 seconds, and the process still runs. Expected: a `taskkill` that is slow but
works stops the process, and one that really hangs still ends at a limit.

## Reproduction

1. On Windows, start 48 idle programs of your own.
2. Call `terminateProcessTree(pid)` with no deadline for all of them at the same time.
3. Count the failed stops and the programs that still run.

Done on 2026-12-26 on commit `a86d849` (32 processors), with a script outside the repo. All 48 stops failed with
`did not end within 5000 ms`, and all 48 programs still ran. On a copy with a limit of 15 s, all 48 stops worked. The
slowest needed 7.4 s. With 64 at the same time, the slowest one that worked needed 9.9 s.

At 48 or more at the same time, Windows can also refuse the calls itself, with `Quota violation` or `Call cancelled`,
most of all just after many `taskkill` calls were ended early. For some minutes even a single call was refused, and
then it worked again. That is a true failure with a clear error. This ticket does not change it.

## Suspected Code Paths

- `plugins/antigravity/scripts/lib/process.mjs:21`, `TASKKILL_TIMEOUT_MS = 5000`: `terminateProcessTree` gives it to
  `runCommandAsync` when the caller has no deadline.

## Root Cause Hypothesis

The limit is shorter than the time that a healthy `taskkill` can need. Confidence: high.

copilot-plugin-cc has the same limit in the same function (`main` on 2026-12-26). codex-plugin-cc (`db52e28`) has no
limit: it waits for `taskkill` with a blocking call.

## Proposed Remediation

**Preferred**: `TASKKILL_TIMEOUT_MS` becomes 12000. Nothing else in the code changes. A caller with a deadline still
gives `taskkill` the time to that deadline.

That is more than the 9.9 s above, and it fits each caller with no deadline:

| Caller | Its own limit | Longest time with 12 s |
| --- | --- | --- |
| The Stop gate, `stop-review-gate-hook.mjs` (`runCompanionTask`) | 60 s are left of the hook's 900 s after the review limit of 14 minutes | 55 s. The stop of the companion: 12 s, or up to 17 s when `taskkill` fails at the end and the plugin waits 5 s for the processes. Then the cancel, 38 s: 1 s, up to 5 s for the start time lookup, up to 17 s for the stop of `agy`, and up to 5 s for each of the three waits for the state lock |
| `/antigravity:cancel`, `antigravity-companion.mjs` (`cancelJob`) | 120 s, the normal limit of a command in Claude Code | 38 s, the second part of the row above |
| `/antigravity:setup`, `print-mode.mjs` (`stopChild`) | 120 s | 117 s: 5 s for the state lock when a flag turns the gate on or off, 30 s for the version check, 60 s for the sign-in check, and one stop of up to 22 s. When the version check has to be stopped, the sign-in check does not run |
| The stop of `agy` at the end of a review or a task, `print-mode.mjs` | None of its own | 7 s more than now |

The `SessionEnd` cleanup, `session-lifecycle-hook.mjs`, has its own deadline and does not change.

**Alternatives**:
- 10 s, as both blind plans say: too near to the 9.9 s that was measured.
- 15 s or more: in the worst case the Stop gate would pass the 900 s of its hook, and Claude Code would end it before it
  answers. 15 s was the first plan, and its review found this.
- No limit, as codex-plugin-cc: a `taskkill` that hangs would hold the command or the hook forever.
- A longer limit in each test: the issue asks for one fix in the shared code, and users have the fault too.

**Files likely to change**:
- `plugins/antigravity/scripts/lib/process.mjs`
- `tests/process.test.mjs`
- `README.md`: the limit, in the line on `taskkill` under "Differences from the Codex plugin", because
  codex-plugin-cc has none
- `docs/operations.md`: the sentence on the 5 seconds of a cancel says that it is about macOS and Linux, and names the
  time on Windows
- `plugins/antigravity/CHANGELOG.md`, and the four files that `npm run bump-version -- 1.0.4` writes

**Tests to add or update** in `tests/process.test.mjs`. No test waits for the limit: a stand-in for the command runner
says how long `taskkill` needs, and compares that with the limit that it gets.
- New: a `taskkill` that needs 10 s and has no deadline counts as a stop. It fails before the fix.
- New: a `taskkill` that never ends, for a process that still runs, is a failed stop with `did not end within 12000 ms`.
  It fails before the fix, because the limit in the text is another one. That the runner itself ends a command at its limit
  has its own test already (`runCommandAsync stops a command that runs past its time limit`).
- Changed on purpose: "terminateProcessTree on Windows gives taskkill the time to its deadline, or 5 s without one" checks
  the old number. It becomes 12 s, in the name too. Its part on the deadline stays as it is.

**Checks**: the commands of the repo, the full test suite 5 times in a row on the Windows PC, and the reproduction above
with the fix. The test of the `SessionEnd` budget is in the suite. After the merge, the release run.

## Risks & Considerations

- A `taskkill` that really hangs now holds its caller for 12 s in place of 5 s. That is rare, and it still ends with the
  same clear error.
- The numbers in the table are worst cases: each wait in the row takes its full time. They leave out the start of the
  programs, and the short retries when another program, such as a virus scanner, holds a file. With all of that in one
  run, the Stop gate or setup can still pass its limit. That is too rare for more code. No test checks the sums, because it
  would only repeat the same numbers. A comment at the constant says what limits it.
- A limit cannot be right for every computer. One that needs more than 12 s still gives the error, as today.

## Open Questions

- None.

## Constitution Check

- **I. Upstream parity**: met. The limit itself is an older difference from upstream, for correctness. The README line on
  `taskkill` now names it.
- **II. Only reviewed code**: met. One number changes, and no code is copied. No new dependency.
- **III. Antigravity CLI through documented interfaces only**: not relevant. No `agy` call changes.
- **IV. Safe by default**: met. The same processes are stopped, and no new one.
- **V. Cross-platform**: met. Only the Windows path uses the limit. macOS and Linux do not change.
- **VI. Tested, including failure paths**: met with the tests above. One existing test changes, because it checks the old
  number. Patch release 1.0.4, because users only see that a fault is gone. The release run comes after the merge.

Mode: bug triage