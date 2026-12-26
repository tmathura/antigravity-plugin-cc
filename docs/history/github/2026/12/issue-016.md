---
kind: "issue"
number: 16
title: "Delete the files of a removed job that were locked"
state: "closed"
state_reason: "completed"
labels: ["bug"]
author: "tmathura"
created_at: "2026-12-22T15:12:53Z"
closed_at: "2026-12-23T02:41:29Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/issues/16"
headings: ["Problem","Expected behaviour","Solution requirements","Acceptance criteria","Plan comparison"]
---

# Issue #16: Delete the files of a removed job that were locked

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Body** by `tmathura`, 2026-12-22T15:12:53Z, https://github.com/tmathura/antigravity-plugin-cc/issues/16

## Problem

The plugin keeps a limited number of jobs. When it removes an old job, `updateState` in `plugins/antigravity/scripts/lib/state.mjs` takes the job out of `state.json` and then deletes its job file, its log and its run folder. When one of these cannot be deleted, for example because another program on Windows holds it open, the error is ignored. The job is no longer in `state.json`, so no later update tries again.

The files then stay on disk for good. They can hold prompts, answers and parts of the user's code. copilot-plugin-cc has the same defect.

## Expected behaviour

Files of a removed job that could not be deleted are deleted by a later update.

## Solution requirements

- A later update tries again to delete what an earlier one left behind.
- A file that is still locked must not fail the update.
- Never delete the files of a job that is in `state.json`, or of a job that is being created at that moment.
- Delete only files whose names have the form of a job id, and follow no link.

## Acceptance criteria

- [x] A test proves that a file that could not be deleted once is gone after a later update.
- [x] A test proves that the files of a listed job and of a job that is being created stay.
- [x] A test proves that a file that is still locked does not fail the update.
- [x] `npm test` and `claude plugin validate .` pass.


## Plan comparison

- **Agree:** Claude, Codex and Copilot name the same cause: the job leaves `state.json` before its files are deleted, so a failed deletion has no id to try again. All three retry in `updateState`, under the state lock, and check each id.
- **Claude and Codex:** keep the ids of removed jobs in `state.json` until their files are gone. The retry touches only these ids, so it cannot hit a job that is being created.
- **Not taken from Copilot:** a scan of the folders for files with no job. It would also find files from a crash, but it needs changes in how every job is created, and the run folders are shared by all workspaces. Copilot itself calls the list simpler. Nothing is released yet, so no old files are waiting.

Bug notes: .specify/bugs/016-locked-files-removed-job/
