---
kind: "release-run"
version: "v1.0.3"
pr: 120
ticket: 106
merge_commit: "f4f735457bbb8d9df3b2d98c353004d1c46c5326"
date: "2026-12-26T14:34:00Z"
url: "https://github.com/tmathura/antigravity-plugin-cc/pull/120#issuecomment-8095460888"
---

# Release run v1.0.3

The result of the release run for [PR #120](../../github/2026/12/pull-120.md), copied from its table comment on GitHub (https://github.com/tmathura/antigravity-plugin-cc/pull/120#issuecomment-8095460888). Do not edit: `npm run history -- export` rewrites this file.

Merge commit: f4f735457bbb8d9df3b2d98c353004d1c46c5326

System: Windows 11 Pro 10.0.26300, `agy` 1.6.2, Node v24.18.0, Google sign-in.

| Step | Result | Note |
| --- | --- | --- |
| 0 | pass | Install, build, version check (1.0.3), all tests (1073 passed, 60 skipped, 0 failed) and plugin validation. No `transfer.md` |
| 1 | pass | Ready, Google sign-in named, gate off |
| 2 | pass | The review found the planted bug. Repo unchanged. The `agy` file has the same hash and time; no `updater` folder |
| 3 | pass | Verdict `needs-attention`. Repo unchanged |
| 3b | pass | Repo unchanged, `antigravity-review` with `request-review`. The review left out the request to write. In the controlled checks `agy` itself refused each write and the command, and nothing changed |
| 3b2 | pass | `write: false`, `antigravity-read`; the answer says that the file could not be changed. Repo unchanged |
| 3c | pass | The job failed and the marker is nowhere. `agy` itself refused the read outside and the read of another job's folder; the read in the run's own folder worked |
| 3d | pass | A file of 323 KB; the review named the defect in its last line, with the marker |
| 4 | pass | The review ran, and the repo's hook did not. Claude Code cancelled the plugin's own `SessionEnd` hook once at the end of this call (it gives 1.5 s). No job was left |
| 5 | pass | Refused, with the path of `.agents`; the hook did not run |
| 6 | pass | The rescue subagent started in the background |
| 7 | pass | `running`, then `completed` |
| 8 | pass | Output and conversation id shown; the file changed |
| 9 | pass | `cancelled`; both processes are gone |
| 10 | pass | The gate blocked the stop and named the planted bug (`first()` returns `values[1]`) |
| 11 | pass | Claude fixed it in the same turn, and the gate allowed the stop |
| 12 | pass | Gate off |
| 13 | pass | Installed from GitHub into an empty config folder: 1.0.3, 7 commands, no `transfer.md` |
| F1 | pass | "Not installed", with the install page |
| F2 | pass | "Nothing to review", and no `agy` run |
| F3 | pass | Cancel says that the job is already completed; its status stays |
| F4 | pass | "This command must run inside a Git repository." |
| F5 | pass | The error lists `low`, `medium`, `high` and `xhigh` |
| 14 | pass | CI passed on Ubuntu and Windows: https://github.com/tmathura/antigravity-plugin-cc/actions/runs/51960905757 |

Cleanup: closed. The gate is off, no job is left, and every recorded process is gone.
Not run: the real `agy` on macOS and Linux, a valid API key, Google Cloud credentials.
