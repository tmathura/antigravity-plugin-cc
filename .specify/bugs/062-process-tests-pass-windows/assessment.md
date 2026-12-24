# Bug Assessment: SessionEnd stops run out of time, and a stored pid is trusted after its process ended

- **Slug**: 062-process-tests-pass-windows
- **Created**: 2026-12-24
- **Source**: pasted text (issue #62, body only, with the measurements of 2026-12-24 and the owner's scope
  decision). The text holds one URL, which was not fetched: `https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51460217542`
  (host `github.com`, allowlisted; the issue already says what the run showed)
- **Verdict**: valid
- **Severity**: high

## Report (summarized)

Issue #62, "Make the process tests pass in every full test run on Windows". Three tests fail in full
`npm test` runs on Windows:

- "SessionEnd returns within 1.5 s and its cleanup stops three running jobs, ..."
  (`tests/runtime-session.test.mjs:110`): often, with `Condition not met within 15000 ms` at line 138
  or 139.
- "a change that does not fit goes to agy as files, and stale gate folders go"
  (`tests/runtime-gate.test.mjs:198`): once locally and once in CI. The folder `stop-gate-6504-old1` of
  an ended process was still there.
- "an event that is cut off after the result stops the run" (`tests/print-mode.test.mjs:137`): once,
  with `still alive; the stop reported no error`.

The issue asks to find the cause of each first, to fix the plugin where the plugin is at fault, and to
add no fixed sleep and no retry. On 2026-12-24 the owner decided that the ticket also takes the
copilot-plugin-cc fixes for #103 (PR #263, commit `0bca11d`) and #114 (PR #265, commit `eb042c6`) where
the cause is the same here.

## Symptom

There are three causes. Each one has its own symptom.

1. **The stop limit is too short.** At the end of a Claude session on a busy Windows computer, the
   cleanup gives up after 2 seconds. The jobs of the session and their `agy` keep running. Expected:
   they are stopped.
2. **A stored pid is trusted.** `/antigravity:cancel` and the cleanup stop any process that has a pid
   from a job record, also a program that got the pid after the job's process ended. A state lock whose
   ended owner's pid is in use again looks held. Expected: only the job's own process is stopped, and
   such a lock is freed.
3. **Three tests use a bare pid as proof.** They take a live pid as "the old process still runs", or the
   pid of an ended process as "no process has this pid". On Windows a new process can have that pid.
   Expected: the tests pass when the process they mean has ended.

## Reproduction

Cause 1, measured on `main` at `2ec454a` (Windows 11, Node 24.18.0, 32 cores, 1119 processes open), in a
scratch copy whose cleanup and `taskkill` calls write their times to a file:

1. Run `node --test tests/*.test.mjs`. The SessionEnd test failed in 3 of 3 runs, at line 138.
2. In each failed run, every `taskkill` of the cleanup ended with `ETIMEDOUT` at its limit of about
   2000 ms. The cleanup kept both jobs with their pids and ended 2.4 s after its start.
3. The processes still alive were the jobs' own: two `task-worker` companions, their two `agy` and the
   two children, with start times before the hook. No pid belonged to a new process.
4. One `taskkill /PID <n> /T /F` of a pid that does not exist takes about 1.56 s on this computer with no
   test running. In the full runs, a single `taskkill` with the 5 s limit took 1.2 to 4.3 s (788 calls,
   median 1.6 s, none ran out of time).
5. With the stop limit at 30 s in the scratch copy, the test passed in 2 of 2 full runs. The six stops
   of the cleanup took 2.5 to 2.9 s.

Cause 2, run on `main` at `2ec454a` with a script outside the repo:

1. Start a program that is not part of the plugin: `node -e "setInterval(() => {}, 1000)"`.
2. Put a job in the state with the status `running`, the pid of that program, and an `updatedAt` of one
   hour before.
3. Call `cancelJob` for the job. The program ends. The same happens with `cleanupSessionJobs`.

Cause 3, from the code:

- The gate test makes the folder `stop-gate-<pid>-old1` with the pid of a process that has just ended
  (`tests/runtime-gate.test.mjs:211`). `removeStaleGateFolders` keeps a folder while `process.kill(pid, 0)`
  works. The folder stayed, so a process had the pid again.
- The print-mode test checks `isAlive(run.client.proc.pid)` right after `exitPromise`
  (`tests/print-mode.test.mjs:142`). With no stop error, `exitPromise` ends only on the `close` event of
  the child, so the child had ended. The failure text says that there was no stop error. So the live pid
  belonged to another process. The same check is at lines 179, 188 and 231.
- The SessionEnd test waits for `pids.every((pid) => !isAlive(pid))` (line 138). No measured failure
  came from a reused pid. But the full suite starts thousands of processes during the 15 s of that wait,
  and a long-running one that gets an old pid fails the test, as in copilot-plugin-cc #103.

## Suspected Code Paths

- `plugins/antigravity/scripts/session-lifecycle-hook.mjs:33-36`: `SESSION_END_BUDGET_MS = 3500` and
  `STOP_WAIT_MS = 2000`. They come from the copilot port, where the hook itself had 5 s. Here the hook
  starts the cleanup as a detached process and returns, so nothing outside limits the cleanup.
- `plugins/antigravity/scripts/lib/process.mjs`, `terminateProcessTree`: it stops any pid that it gets.
- `plugins/antigravity/scripts/antigravity-companion.mjs`, `cancelJob`, and
  `session-lifecycle-hook.mjs`, `cleanupSessionJobs`: they pass the stored pids.
- `antigravity-companion.mjs`, `enqueueBackgroundTask` (`pid: child.pid`) and `runClaimedTask`
  (`pid: process.pid`), and `lib/tracked-jobs.mjs`, `runTrackedJob`, `guardAgyStart` and
  `saveSurvivingAgy`: they save a pid and nothing else about the process.
- `lib/state.mjs`, `isPidAlive` with `reclaimDeadLock`, `nextReclaimLevel` and `describeLockBlocker`: a
  lock owner counts as alive when any process has its pid.
- `tests/runtime-session.test.mjs:138`, `tests/runtime-gate.test.mjs:211`,
  `tests/print-mode.test.mjs:142,179,188,231`: a bare pid as proof.

Not affected: `lib/print-mode.mjs` and the Stop hook's own companion. They stop a child that they
started and still hold, so the system cannot give its pid away. The gate hook's `removeStaleGateFolders`
keeps a folder for a pid that is in use again; that only leaves a folder until a later gate, so it does
not change.

## Root Cause Hypothesis

1. The cleanup's time limit was sized for a hook with 5 s, but one `taskkill /T` needs 1.2 to 4.3 s on a
   Windows computer with many processes. Confidence: high, measured.
2. A pid names a process only while that process lives. The records keep the pid for longer and hold
   nothing else that identifies the process. Confidence: high, shown with a script. It is the defect of
   copilot-plugin-cc #114, in code that both ports share.
3. The tests have the same wrong idea of a pid as cause 2. Confidence: high for the gate test and the
   print-mode test (the code leaves no other way to that failure text), medium for the SessionEnd test
   (not seen here, seen in copilot-plugin-cc #103).

## Proposed Remediation

**Preferred**, in four parts.

**A. Give the detached cleanup enough time.** In `session-lifecycle-hook.mjs`, `STOP_WAIT_MS` becomes
10000 and `SESSION_END_BUDGET_MS` 11500, so the rest of the budget stays 1500 ms as now. The hook still
starts the cleanup and returns at once, so Claude Code's 1.5 s is kept. 10 s is about 3.5 times the
2.9 s that six stops took in the full suite, and 2 times the 5 s that one `taskkill` of a cancel gets.
It also covers part B's worst case on Windows, a start time lookup before the `taskkill`.

**B. Port copilot-plugin-cc #114 (commit `eb042c6`): a mark next to each saved pid.** The code is taken
from that commit, with `copilot` changed to `agy` in names. Fields: `pidMark` and `agyPidMark` in the job
record, `mark` in the lock owner. Each is written in the same update as its pid. A mark has one or more
of these:

- `pipe` (Windows): the name of a named pipe with a random UUID, `antigravity-companion-<uuid>`. The
  companion holds one pipe for itself and one for its `agy`, which it closes in the `exit` event of
  `agy`. Windows removes a pipe when its process ends, also when it is killed.
- `start` (Linux and macOS): the start time as the system gives it: the boot id and the ticks of
  `/proc/<pid>/stat`, or the line of `/bin/ps -o lstart=` in UTC with the C locale.
- `savedAt`: the time at which the living process got this mark.

In `lib/process.mjs`: `markSelf()`, `markProcess(pid)`, `holdChild(child)` (called in `lib/antigravity.mjs`
right after `agy` starts), `isKnownReuse()` for the lock, and `terminateProcessTree(pid, { mark })`, which
first decides who has the pid:

1. No process has it: on Windows nothing is stopped and no `taskkill` starts. On macOS and Linux only
   the group gets a signal, never the pid alone.
2. The marked process has it (the pipe is there, or the start time is the same, or the process started
   before `savedAt`): it is stopped as now.
3. Another program has it: nothing is stopped, and the result has `reused: true`.
4. The plugin cannot tell (the start time cannot be read, or no time is left): nothing is stopped, and
   an error names the pid, so the caller keeps it for a new cancel.

On Windows the start time comes from PowerShell, started from the system folder with an argument array,
only when the pipe is gone. The lookup counts toward the caller's deadline.

Callers, as in the copilot commit:

- `cancelJob` and `cleanupSessionJobs` pass the mark with each pid, through `stopJobProcesses` in
  `lib/tracked-jobs.mjs`. On Windows the stop of `agy` starts when the companion's stop has ended, or
  after 1 second at most.
- `cancelJob` clears a pid that another program has, and adds
  `PID <n> now belongs to another program, so it was not stopped.` to the job's `errorMessage`. The
  cancel report shows that line (`lib/render.mjs`). Cancel clears the pids after both stops, in one
  update.
- The cleanup treats such a pid as an exited one. A job that stays gets the note.
- A record of an older version has no mark. `stopMarks` uses the time of its last save. Cancel and the
  cleanup save that time as the mark in the update that marks the job cancelled, because that update
  changes `updatedAt`. So a second cancel still compares with the old time.
- `lib/state.mjs` writes `mark: markSelf()` in each lock owner. An owner counts as dead when its pid is
  free, or when its pipe or start time shows another process. A lookup that fails counts as alive.
  PowerShell is never used for a lock: on Windows the check is the list of pipes, on Linux `/proc`, and
  on macOS one `ps` call for each owner, with 1 second at most and never more than the lock wait has
  left.

One place has no match in copilot: `saveSurvivingAgy` in `lib/tracked-jobs.mjs` saves the pid of an `agy`
that could not be stopped. It saves `agyPidMark: markProcess(agyPid)` with it.

**C. Port copilot-plugin-cc #103 (commit `0bca11d`) to the SessionEnd test.** Each process of the three
old jobs opens one connection to the test, through a small file that `NODE_OPTIONS --require` loads. The
test waits until all nine are open, and after the hook until they are closed, in place of
`isAlive(pid)`. The 1.5 s limit of the hook, the job checks and the other session's job stay.

**D. The other two tests.** The gate test uses `deadPid()`, a pid that no system gives to a process
(2147483644). It moves from `tests/state.test.mjs` to `tests/helpers.mjs`, as in the copilot commit. The
four print-mode checks wait for the pid in `closedPids` of `tests/agy-helpers.mjs` (`waitFor`, a poll
with a time limit), which holds the children of the test that gave their `close` event; one test of that
file does this already. A result can come just before the `close` event, so the check is a wait.

**The two blind plans** (Codex, Copilot) agree on the three causes and on parts A to D. Copilot would
also pass marks to the stops of `print-mode.mjs` and the Stop hook; those hold their child, so its pid
cannot change hands. Codex would reproduce the gate and print-mode failures under load first; each was
seen once in many runs, and the code leaves one way to each failure text.

**Alternatives**:

- Part A alone: the smallest change that makes the measured failure go. It leaves cause 2, which the
  owner asked to close in this ticket.
- No time limit for the cleanup's stops: a `taskkill` that hangs would keep the cleanup for its own 5 s
  for each stop, and the deadline code and its tests would have no use.
- Fewer test files at once: it hides cause 1 in the tests, and real sessions keep it.

**Files likely to change**:

- `plugins/antigravity/scripts/session-lifecycle-hook.mjs`, `antigravity-companion.mjs`
- `plugins/antigravity/scripts/lib/process.mjs`, `state.mjs`, `tracked-jobs.mjs`, `antigravity.mjs`,
  `render.mjs`
- `tests/process.test.mjs`, `state.test.mjs`, `runtime-jobs.test.mjs`, `runtime-session.test.mjs`,
  `runtime-gate.test.mjs`, `print-mode.test.mjs`, `render.test.mjs`, `helpers.mjs`
- `README.md` ("Differences from the Codex plugin"), `docs/architecture.md`, `docs/operations.md`,
  `UPSTREAM.md` ("Fixes from the sister repo"), `plugins/antigravity/CHANGELOG.md`, and the version files
  (1.0.1, a patch: a fix, and no command changes)

**Tests to add or update** (the tests of the copilot commits, with the names of this repo):

- A job that names the pid of a process that the test started for another purpose, saved before that
  process started: cancel and SessionEnd do not stop it. Cancel clears the pid and writes the note.
- The same with a mark whose pipe is gone, and on Linux with another `start`.
- On Windows, a companion's stop that also ends `agy`: no second `taskkill` starts. A companion's stop
  that hangs: the stop of `agy` still starts in time.
- A record of an older version: the time of its last save decides, also in a second cancel after a
  first stop that failed.
- The start time cannot be read: nothing is stopped, the pid stays, and the error names it. The lookup
  gets only the time that is left before the deadline.
- A `ps` program in a folder of the `PATH` is not used.
- A SessionEnd job that stays has the note.
- A lock whose owner's pid belongs to another process is freed; so is a reclaim level. A live owner
  keeps its lock, also when the lookup fails.
- The two budget tests of the cleanup get the new limits: "taskkill never ends" (under 11500 ms) and
  "a live process holds the state lock" (under 13000 ms). The first one still reaches `taskkill`: its
  records have no time, so they get no mark and no lookup.
- The SessionEnd test, the gate test and the print-mode checks, as parts C and D say.

**Checks**: `npm ci --include=dev`, `npm run build`, `npm run test:short`, `npm run check-version` and
`claude plugin validate .`; five full `npm test` runs in a row on Windows; the script of cause 2 again:
the other program stays alive. After the merge, the release run.

## Risks & Considerations

- Between a check and its stop, the pid could still change hands. That time is now short (the start of
  one `taskkill`), not hours. Closing it fully needs a handle on the process, which Node does not give.
- On Windows, a stop of an `agy` whose companion was killed outright costs a PowerShell start, which can
  take seconds on a busy computer. With the 10 s limit there is time for it.
- The two budget tests take longer: about 10 s and 11.5 s, in place of 2 s and 3.5 s.
- Start times from `ps` have whole seconds. A pid that is used again within the same second is not
  noticed.
- A lock left by version 1.0.0 whose pid is in use again still blocks, as now. The error names the file
  to delete.
- Any local user can see a pipe's name and connect. The connection is closed at once and carries no data.
- macOS is not tested in CI (paused, #26) or by hand.
- The same defect is in upstream codex-plugin-cc. It is reported there as openai/codex-plugin-cc#881.

## Open Questions

- None.

## Constitution Check

- **I. Upstream parity**: met. No command, flag or file name changes. The pid check and the longer
  cleanup are correctness differences, listed in the README section "Differences from the Codex plugin".
- **II. Only reviewed code**: met. Part B comes from copilot-plugin-cc commit `eb042c6`
  (`process.mjs`, `state.mjs`, `tracked-jobs.mjs`, `copilot.mjs`, `copilot-companion.mjs`,
  `session-lifecycle-hook.mjs`, `render.mjs` and their tests), part C from commit `0bca11d`
  (`tests/runtime-hooks.test.mjs`). The PR lists them and says that they were read line by line. Node
  built-ins only, and no new dependency.
- **III. Antigravity CLI through documented interfaces only**: met. No `agy` call changes.
  `lib/antigravity.mjs` only calls `holdChild` on the process that it started.
- **IV. Safe by default**: met. Fewer processes can be stopped than before. PowerShell and `ps` start
  with an argument array and no shell, from the system folder, and the only value in the arguments is a
  checked integer. The records get no private data.
- **V. Cross-platform**: met. Each system has its own check. The rule against PowerShell is for repo
  scripts and the workflow; the plugin starts it as a program only where Windows offers nothing else.
- **VI. Tested, including failure paths**: met with the tests above. Patch release 1.0.1, then the
  release run after the merge.
