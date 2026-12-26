# Bug Assessment: a live process counts as gone when Windows misses its pipe

- **Slug**: 101-missed-pipe-live-process
- **Created**: 2026-12-26
- **Source**: pasted text (issue #101 and its one comment)
- **Verdict**: valid
- **Severity**: medium. It is rare and needs a busy computer, but then a cancel can leave a companion running.

## Report (summarized)

On Windows the plugin marks a process with a named pipe, and looks for its name in the list of
`\\.\pipe\` to see if the process still lives. While other programs start and stop, Windows can give a list
that misses a pipe that exists. The issue measured this on 2026-12-26 on a Windows 11 PC, with about 24
programs that started and stopped all the time: 13 of 1155 looks at a new pipe missed it, and 1 of 23100
looks at pipes that stayed open. A second look at once found the pipe each time.

Two tests failed from it in 2 of 5 full test runs of that day: `tests/process.test.mjs:1121` and
`tests/runtime-jobs.test.mjs:737`. The comment on the issue names a third one that failed once,
`tests/runtime-gate.test.mjs:313`, and says that the cause is not proved.

## Symptom

When the list misses the pipe of a process that lives, the plugin takes the process for gone. Expected: a
process counts as gone only when its pipe is really gone.

## Reproduction

1. On Windows, run the full test suite of this repo (`npm run test:short`).
2. At the same time, let a script make a named pipe, read the list of `\\.\pipe\` at once, and read it again
   when the name is missing.

Done on 2026-12-26 on commit `a87e679`: 14574 new pipes, 4 of them missing in the first list, none missing in
the second. Five pipes that stayed open were never missing. All tests passed in this run. Other loads (many
short `cmd` and `node` processes, with up to 700 pipes in the list) did not show the fault that day, so how
often it happens depends on more than the number of programs.

## Suspected Code Paths

- `plugins/antigravity/scripts/lib/process.mjs:278`, `pipeExists`: one list decides. Its three callers:
  - `isKnownReuse` (line 416), for the state lock: it returns `true` for an owner that lives. The issue says that
    `state.mjs` then takes the lock away. That needs two misses, because `reclaimDeadLock` (`state.mjs:558`)
    checks the owner again just before it deletes the lock. So one miss only starts a reclaim for nothing.
  - `matchesMark` (line 438), for a stop: a mark with only a pipe (the companion's own mark) gives `false`, so
    the companion is not stopped. A mark that also has `savedAt` (a held child) falls back to the start time,
    which is safe but slower.
  - `openPipe` (line 293): it closes a good pipe, and the mark gets no `pipe`. That is safe, but the two tests
    above ask for the `pipe`.

## Root Cause Hypothesis

`pipeExists` treats one directory list as proof that the pipe is gone. Windows gives such a list in parts, and
pipes that come and go between two parts can make it leave out an entry. That the fault is in the list, and
not in the pipe, is measured: the pipe is in the next list. Confidence: high for the cause in `pipeExists`,
medium for the reason inside Windows.

For `tests/runtime-gate.test.mjs:313` the cause stays open. The fix can end it, but nothing proves that.

## Proposed Remediation

**Preferred**: in `pipeExists`, read the list again at once when the name is not in the first one. Only a name
that is missing from both lists is gone. No caller changes. A name that is in the first list costs nothing
more. A pipe that is really gone costs one more list: 2 ms on average, 17 ms at most in the measurements. That is no
long wait for the state lock (5 seconds) or for the end of a session (11.5 seconds). An error of a lookup goes
to the caller, as now.

Two looks are enough: of the 18 looks that missed a pipe (14 in the issue, 4 here), none was followed by a
second miss. If both looks miss at the same rate and do not depend on each other, both miss about 1 in 8000
new pipes at the worst measured rate.

**Alternatives**:
- More than two looks, or looks until a time limit: more code and more time for each pipe that is gone, and no
  measured case needs it.
- Connect to the pipe: rejected by the issue. A connect uses the pipe up while its holder is busy.
- Look again in each caller: three places in place of one.

**Files likely to change**:
- `plugins/antigravity/scripts/lib/process.mjs`
- `tests/process.test.mjs`
- `plugins/antigravity/CHANGELOG.md`, and the four files that `npm run bump-version -- 1.0.2` writes

**Tests to add** to `tests/process.test.mjs`, all with a replaced list, so that they do not depend on the load. No
existing test changes. The first three fail before the fix:
- The first list misses the pipe and the second has it. A stop ends the marked process with `taskkill` (before
  the fix: `reused`), and `isKnownReuse` says `false` (before the fix: `true`).
- The first list misses a pipe that was just made (Windows only, with a real pipe): the mark of a held child
  still has its `pipe`.
- The first list misses the pipe and the second look fails: nothing is stopped, the error says that the plugin
  could not check the process, and `isKnownReuse` says `false`.
- No list has the pipe: the process counts as gone, after exactly two lists.

`tests/state.test.mjs` gets no new test: because of the second check there, a test with one missed list passes
before the fix too.

**Checks**: the commands of the repo, and five full `npm test` runs in a row on Windows. A failure of the
`taskkill` limit (#95) does not count. After the merge, the release run.

## Risks & Considerations

- A pipe that both lists miss still counts as gone. The measurements show no such case, but they cannot rule
  it out.
- The state lock and its wait do not change. A lock whose owner has ended is still freed.
- `README.md` and `docs/operations.md` say which mark is used and not how the list is read, so they stay as
  they are.
- `copilot-plugin-cc` has the same code and the same fault. codex-plugin-cc does not use pipes for this.

## Open Questions

- None.

## Constitution Check

- **I. Upstream parity**: met. No command, flag, file name or function name changes. The process mark is
  already in the README section "Differences from the Codex plugin".
- **II. Only reviewed code**: met. The code is written here. Node built-ins only, and no new dependency.
- **III. Antigravity CLI through documented interfaces only**: not relevant. No `agy` call changes.
- **IV. Safe by default**: met. A marked process is still stopped only when its pipe is in a list, or, for a mark
  that has a time, when its start time fits. A lookup that fails still stops nothing. No permission and no saved
  file changes.
- **V. Cross-platform**: met. Only the Windows way changes. macOS and Linux do not use `pipeExists`.
- **VI. Tested, including failure paths**: met with the tests above. Patch release 1.0.2, because users only
  see that a rare fault is gone. The release run comes after the merge.

Mode: bug triage
