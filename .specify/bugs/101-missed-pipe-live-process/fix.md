# Bug Fix: a live process counts as gone when Windows misses its pipe

- **Slug**: 101-missed-pipe-live-process
- **Fixed**: 2026-12-26
- **Assessment**: ./assessment.md
- **Status**: applied

## Summary

`pipeExists` now reads the list of pipes a second time, at once, when the name is not in the first list.
Only a pipe that both lists miss counts as gone.

## Changes

| File | Change | Notes |
|------|--------|-------|
| `plugins/antigravity/scripts/lib/process.mjs` | modified | The second look in `pipeExists`. No caller changes. |
| `tests/process.test.mjs` | added tests | Four tests and the small helper `mockPipeLists`. |

The version and the CHANGELOG are done by the main session in the same PR. No other doc changes, as the
assessment says.

## Tests Added or Updated

All in `tests/process.test.mjs`. No existing test changed.

- "a pipe that only the first list misses still proves that its process lives": a stop runs `taskkill`, and
  `isKnownReuse` says `false`.
- "a held child gets its pipe also when the first list misses the new pipe": Windows only, with a real pipe.
- "a second look at the pipes that fails stops nothing and proves nothing": the stop gives the error that the
  plugin could not check the process, and `isKnownReuse` says `false`.
- "a pipe that two lists miss is gone, and no third list is read".

## Local Verification

On Windows 11, Node 24.18.0.

Before the fix, this command gave exit 1, with all four tests failed:

```
node --test --test-name-pattern "first list misses|second look at the pipes|two lists miss" tests/process.test.mjs
```

- First test: `reused: true`, no command and `reuse: true`, in place of `taskkill` and `false`.
- Second test: the mark had only `savedAt`, and no `pipe`.
- Third test: no error, and `reuse: true`.
- Fourth test: only one list was read, not two. The process already counted as gone.

After the fix:

- The same command: 4 passed, exit 0.
- `node --test tests/process.test.mjs`: 66 passed, 6 skipped, 0 failed.
- `node --test tests/state.test.mjs`: 97 passed, 28 skipped, 0 failed.
- `npm run build` and `git diff --check`: exit 0.

The full test suite was not run in this step.

## Deviations from Assessment

None.

## Follow-ups

- The full `npm test` runs that the assessment names under "Checks".
- `copilot-plugin-cc` has the same fault.
