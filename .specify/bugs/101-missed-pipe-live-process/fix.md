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
- "a held child gets its pipe also when the first list misses the new pipe": Windows only. The
  pipe is really made, but both lists come from the test, and the second one holds the name of that pipe.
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

The full test suite was not run in this step. `test.md` has the full runs that the assessment names under
"Checks".

## Deviations from Assessment

- 2026-12-26, review round 1: the test "a held child gets its pipe also when the first list misses the new
  pipe" no longer reads the real list of Windows.
  - Why: its second look was the first real look at a new pipe. Windows can miss a new pipe there (19 of 13399
    looks in the measurements), and then the test fails although the code is right.
  - What changed: the test notes the name of the pipe when `net.Server.prototype.listen` is called, and still
    lets the real call run. The first list does not have the name, and the second one has it. The test still
    runs only on Windows, because `holdChild` makes a pipe only there.
  - The plugin code did not change.
  - The new form was also seen to fail without the fix, with the old single look put back by hand. It gave
    exit 1: `Expected values to be strictly deep-equal`, with `[ 'savedAt' ]` in place of
    `[ 'pipe', 'savedAt' ]`. So the mark had no pipe. With the fix back in place, the test passes.

## Follow-ups

- `copilot-plugin-cc` has the same fault.
