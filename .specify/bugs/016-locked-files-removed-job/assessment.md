# Bug Assessment: Locked files of a removed job stay on disk

- **Slug**: 016-locked-files-removed-job
- **Created**: 2026-12-23
- **Source**: GitHub issue #16, pasted text
- **Verdict**: valid
- **Severity**: medium

## Report (summarized)

The plugin keeps 50 finished jobs. When it removes an older one and a file of that job is locked, the
file stays on disk for good. It can hold a prompt, an answer or parts of the user's code.

## Symptom

A job file, log or run folder that could not be deleted once is never deleted. A later update should
delete it.

## Reproduction

1. Have 51 finished jobs, and let another program on Windows hold the log of the oldest one open.
2. Run any command that updates the state. The job leaves `state.json`, and its log stays.
3. Close the other program and run more commands. The log still stays.

A test can do the same: `fs.unlinkSync` fails once with `EBUSY`, then works.

## Suspected Code Paths

- `plugins/antigravity/scripts/lib/state.mjs:660` (`updateState`): it saves `state.json` without the
  job, then deletes the three items and ignores an error ("Left behind").
- `plugins/antigravity/scripts/lib/state.mjs:302` (`loadState`): it reads the state, so a new field
  gets its default there.

## Root Cause Hypothesis

`updateState` tries to delete only the files of jobs that the same update removes. After that, nothing
knows the id of the job, so nothing can try again. Confidence: high.

## Proposed Remediation

**Preferred**: `state.json` gets the field `removedJobs`, a list of job ids.

1. Each update builds the list before it saves: the ids of the old list, plus the ids that this
   update removes. It leaves out an id that is in `jobs`, an id that does not have the form of a job
   id, and an id with no job file, no log and no run folder left. An item that cannot be checked, for
   example because it is locked, counts as still there, and the update goes on.
2. It saves the state with that list, and then tries to delete the files of each id in it. As now,
   one failed delete does not stop the others and does not fail the update.
3. The next update drops the ids whose files are gone, and tries the others again.

The ids are saved before the delete, so a process that is killed in between loses nothing. A job
that is being created is never in the list, because only a job that was in `jobs` gets there.

**Alternatives**:

- A scan of the folders for files with no job (Copilot's blind plan). It would also find files of a
  crash, but each job would have to be created under the state lock, and all workspaces share the
  `runs` folder. Rejected: more code, and a risk for new jobs.

**Files likely to change**:

- `plugins/antigravity/scripts/lib/state.mjs`
- `tests/state.test.mjs`
- `docs/operations.md`
- `.specify/specs/002-antigravity-plugin-port/data-model.md`

**Tests to add or update**:

- A job file, a log and a run folder that cannot be deleted are gone after a later update, and the
  list is empty after the one that follows.
- While the files stay locked, each update works, and the id stays in the list, also when the check for
  the files fails.
- The files of a listed job stay, also when its id is in `removedJobs`. The files of a job that is
  being created stay.
- A damaged id in `removedJobs`, or a value that is no list, deletes nothing. A link in place of a run
  folder is removed, and its target stays (the test that exists covers the delete function).

## Risks & Considerations

- After a removal, the id stays in `state.json` until the next update. It holds no user data.
- Files that an older version left behind are not found. No version is released yet.
- copilot-plugin-cc has the same defect.

## Open Questions

None.

## Constitution Check

| Principle | Result | Proof or reason |
| --- | --- | --- |
| I. Upstream parity | Met | No command, option or output changes. |
| II. Only reviewed code | Met | Written in this repo. No dependency. |
| III. Documented `agy` interfaces only | Not relevant | No `agy` call changes. |
| IV. Safe by default | Met | Prompts and code do not stay on disk. Each id is checked before it is part of a path, and links are not followed. |
| V. Cross-platform | Met | Only Node file calls. The case is mostly one of Windows. |
| VI. Tested, including failure paths | Met | The tests above. |
