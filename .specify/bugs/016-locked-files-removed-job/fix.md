# Bug Fix: Locked files of a removed job stay on disk

- **Slug**: 016-locked-files-removed-job
- **Fixed**: 2026-12-23
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`state.json` now keeps the id of a removed job until its files are gone, and each update tries to delete
what is left.

## Changes

| File | Change | Notes |
| --- | --- | --- |
| `plugins/antigravity/scripts/lib/state.mjs` | modified | The field `removedJobs`; `updateState` retries; `listJobItems` and `hasJobItems` |
| `docs/operations.md` | modified | Says that the plugin tries again |
| `.specify/specs/002-antigravity-plugin-port/data-model.md` | modified | The new field |

## Tests Added or Updated

- `tests/state.test.mjs`: locked files do not fail an update, and a later update deletes them; the files
  of a job that is being created stay. It fails on the old code.
- `tests/state.test.mjs`: a list that names a listed job, or is damaged, deletes no file of another job.

## Local Verification

See `test.md`.

## Deviations from Assessment

- `removeJobFile` did the same as `removeFileIfExists` and had no other caller, so it is gone.

## Follow-ups

- copilot-plugin-cc has the same defect.
