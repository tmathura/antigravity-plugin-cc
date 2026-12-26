---
kind: "release"
id: 496373790
tag: "v1.0.1"
name: "v1.0.1"
draft: false
prerelease: false
author: "tmathura"
created_at: "2026-12-24T15:47:23Z"
published_at: "2026-12-24T16:47:51Z"
target: "75e041e95e09743d89b3f542b3df84e4f6e418cc"
tag_commit: "75e041e95e09743d89b3f542b3df84e4f6e418cc"
url: "https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.1"
---

# Release v1.0.1

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Notes** by `tmathura`, 2026-12-24T16:47:51Z, https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.1

- The end of a Claude session now stops the session's jobs also on a busy Windows computer. Before, the cleanup
  gave up after 2 seconds, and the jobs and their `agy` kept running. It now has 10 seconds for the stops.
- `/antigravity:cancel` and the end of a Claude session no longer stop another program. Before, when a job's
  companion was killed, the job kept its process id. If the system gave that id to another program, a later cancel
  or the end of the session stopped that program and all that it started. Now the plugin checks that the process
  still belongs to the job. Cancel says when it does not.
- This also covers jobs that version 1.0.0 saved. If the plugin cannot check a process, it does not stop it. The
  job keeps the process id, and you can run the cancel again. For a job that version 1.0.0 had already cancelled,
  the plugin can often not tell. Cancel then names the process id, so that you can look at the process and end it by
  hand.
- A state lock whose owner has ended is now freed also when another program has the owner's process id. Before,
  each job command failed until that program ended.


## What's Changed
* [#26] Pause the macOS job in CI by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/27
* [#28] End a review loop when no finding changes a contract by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/61
* [#64] End a loop on approval only when no finding is left to fix by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/65
* [#29] Print short test output in the ticket workflow by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/66
* [#30] Build the spec review page once before a push by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/67
* [#31] Split workflow-manual into step files by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/68
* [#62] Stop SessionEnd jobs in time, and only a job's own process by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/69


**Full Changelog**: https://github.com/tmathura/antigravity-plugin-cc/compare/v1.0.0...v1.0.1
