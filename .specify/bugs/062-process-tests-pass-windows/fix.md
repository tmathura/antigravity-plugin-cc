# Bug Fix: SessionEnd stops run out of time, and a stored pid is trusted after its process ended

- **Slug**: 062-process-tests-pass-windows
- **Fixed**: 2026-12-24
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

The detached SessionEnd cleanup now gives its stops 10 seconds, not 2, so a slow `taskkill` no longer leaves
the jobs running. Each saved pid now has a mark that names its process, taken from copilot-plugin-cc commit
`eb042c6`. Cancel, the cleanup and the state lock use the mark, so a program that only has an old pid is not
stopped. Three tests no longer take a bare pid as proof.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `plugins/antigravity/scripts/session-lifecycle-hook.mjs` | modified | `STOP_WAIT_MS` 10000 and `SESSION_END_BUDGET_MS` 11500. The cleanup saves the marks, stops through `stopJobProcesses` with the mark of each pid, and writes the note for a pid that another program has. |
| `plugins/antigravity/scripts/lib/process.mjs` | modified | `markSelf`, `markProcess`, `holdChild`, `isKnownReuse`; `terminateProcessTree` takes `options.mark` and checks who has the pid before it stops anything; `runCommand` takes `timeoutMs`. |
| `plugins/antigravity/scripts/lib/tracked-jobs.mjs` | modified | `pidMark` and `agyPidMark` are saved with their pids, also in `saveSurvivingAgy`. New: `stopMarks`, `reusedPidNote`, `stopJobProcesses`. |
| `plugins/antigravity/scripts/antigravity-companion.mjs` | modified | The launcher and the worker save `pidMark`. `cancelJob` saves the marks, stops through `stopJobProcesses`, and clears the pids in one update after both stops. |
| `plugins/antigravity/scripts/lib/antigravity.mjs` | modified | `holdChild` right after `agy` starts. |
| `plugins/antigravity/scripts/lib/state.mjs` | modified | A lock owner has a `mark`. An owner whose pid another process has counts as dead. |
| `plugins/antigravity/scripts/lib/render.mjs` | modified | The cancel report shows each "now belongs to another program" note as a line. |
| `tests/helpers.mjs` | modified | `deadPid()` moved here from `tests/state.test.mjs`. |
| `tests/process.test.mjs`, `tests/state.test.mjs`, `tests/runtime-jobs.test.mjs`, `tests/render.test.mjs` | added tests | The tests of the copilot commit, with the helper names of this repo. |
| `tests/runtime-session.test.mjs` | modified, added test | The connection check of copilot-plugin-cc commit `0bca11d`, the new limits in the two budget tests, and one new test. |
| `tests/runtime-gate.test.mjs` | modified | `deadPid()` in place of the pid of an ended process. |
| `tests/print-mode.test.mjs` | modified | Four checks wait for the child's `close` event. |
| `README.md`, `docs/architecture.md`, `docs/operations.md`, `UPSTREAM.md` | modified | The two differences from the Codex plugin, the limits, what cancel says, and the two rows for the copilot fixes. |
| `plugins/antigravity/CHANGELOG.md`, `package.json`, `package-lock.json`, `plugins/antigravity/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | modified | Version 1.0.1, a patch: fixes only, and no command, flag or output shape changes. |

Copied from copilot-plugin-cc and read line by line: commit `eb042c6` (`plugins/copilot/scripts/lib/process.mjs`,
`state.mjs`, `tracked-jobs.mjs`, `copilot.mjs`, `render.mjs`, `copilot-companion.mjs`,
`session-lifecycle-hook.mjs`, and `tests/helpers.mjs`, `process.test.mjs`, `state.test.mjs`,
`runtime-jobs.test.mjs`, `runtime-hooks.test.mjs`, `render.test.mjs`) and commit `0bca11d`
(`tests/runtime-hooks.test.mjs`).

## Diff Highlights

```js
// session-lifecycle-hook.mjs
// Nothing outside limits the cleanup, because the hook does not wait for it. On a Windows computer with
// many processes, one taskkill of a tree takes 1 to 4 s.
const SESSION_END_BUDGET_MS = 11500;
const STOP_WAIT_MS = 10000;
```

```js
// process.mjs, terminateProcessTree
if (options.mark) {
  const owner = await findPidOwner(pid, options.mark, platform, killImpl, options);
  if (owner === "another") {
    return { attempted: false, delivered: false, method: null, reused: true };
  }
  ...
}
```

## Tests Added or Updated

- `tests/process.test.mjs`: 13 tests for the marks. Windows: the pipe, and the start time through PowerShell
  with its 50 ms slack. macOS: `/bin/ps`. Linux: `/proc`. A mark with an unsure time. An ended group leader.
  A pid that no process has. A start time that cannot be read. The lookup inside the deadline. The real
  lookup, with a `ps` in the `PATH` that must not run. The System process on Windows. A held child's pipe.
  A process's own mark.
- `tests/state.test.mjs`: a lock and a reclaim level whose owner's pid another process has are passed; a live
  owner keeps its lock, also when the lookup fails.
- `tests/runtime-jobs.test.mjs`: a cancel does not stop a program that has a job's pid, and says so (records
  with a mark and records of version 1.0.0); a cancel that cannot check a pid keeps it with its old time, so
  a second cancel is safe; a cancel stops a live companion with no lookup, and the `agy` of a killed
  companion; on Windows no second `taskkill` starts; a companion's stop that hangs does not hold back the
  stop of `agy`; the record is updated once, after both stops; one failed update is named once.
- `tests/runtime-session.test.mjs`: "SessionEnd does not stop a program that now has a job's pid; it removes
  that job, and notes the pid in one that stays" (new). The three-jobs test waits on connections. The two
  budget tests have the limits 11500 ms and 13000 ms.
- `tests/render.test.mjs`: the cancel report names each pid that another program has.
- `tests/runtime-gate.test.mjs`, `tests/print-mode.test.mjs`: as the assessment says.

## Local Verification

On Windows 11, Node 24.18.0:

- `npm ci --include=dev`, `npm run build`: passed.
- Each changed test file alone (`node --test --test-reporter=dot tests/<name>.test.mjs`): passed.
- `npm run test:short`: passed (exit 0, 207 s).
- `npm run check-version`: "All version metadata matches 1.0.1."
- The script of cause 2 in the assessment, against this fix: after `cancelJob` and after
  `cleanupSessionJobs`, the other program is still alive. On `main` both stopped it.

## Deviations from Assessment

- The ported test "a cancel stops a live companion with no start time lookup, and the agy of a companion
  that was killed" ends the child of `agy` itself on Windows when the companion was killed first. On
  Windows, `agy` ends with its killed companion, and nothing can find the child that it left. Two tests on
  `main` do the same step.
- The README bullet on the end of a session also says that the cleanup has more time for the stops. The
  assessment named only the pid check as a README difference. The limit itself is in `docs/operations.md`.
- `UPSTREAM.md` gets one sentence that says a later sister-repo fix gets a row at the end of its table.

## Follow-ups

- macOS is not tested: its CI job is paused (#26).
- Other tests still wait until a bare pid is gone. None of them failed in the runs that the issue lists.
