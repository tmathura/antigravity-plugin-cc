---
kind: "release"
id: 494059642
tag: "v1.0.0"
name: "Initial Release"
draft: false
prerelease: false
author: "tmathura"
created_at: "2026-12-23T05:18:11Z"
published_at: "2026-12-23T05:27:18Z"
target: "b5ced7657d2caf91f070ee49ffa50d55d31831f6"
tag_commit: "b5ced7657d2caf91f070ee49ffa50d55d31831f6"
url: "https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.0"
---

# Release v1.0.0: Initial Release

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Notes** by `tmathura`, 2026-12-23T05:27:18Z, https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.0

- Initial version of the Antigravity plugin for Claude Code, a port of the Codex plugin 1.0.6.
- Code reviews of your changes: `/antigravity:review` and `/antigravity:adversarial-review`.
- Tasks for `agy`: `/antigravity:rescue`, with `/antigravity:status`, `/antigravity:result` and `/antigravity:cancel`
  for background jobs.
- `/antigravity:setup` checks the install and the sign-in, and turns the optional review gate on or off.


## What's Changed
* [#1] Bring in the project rules and ticket workflow by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/11
* [#2] Choose the agy transport and map the Codex calls by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/12
* [#3] Add the base layout, version check, CI and test setup by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/13
* [#4] Port the shared runtime modules by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/14
* [#5] Add the agy adapter and /antigravity:setup by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/17
* [#15] Keep Windows paths and apostrophes in command arguments by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/18
* [#6] Add the review and adversarial-review commands by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/19
* [#7] Add rescue, background tasks and the job commands by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/21
* [#20] Keep the text after a slash command away from the shell by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/22
* [#16] Delete the files of a removed job that were locked by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/23
* [#8] Add the Stop-hook review gate and session hooks by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/24
* [#9] Release version 1.0.0 by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/25

## New Contributors
* @tmathura made their first contribution in https://github.com/tmathura/antigravity-plugin-cc/pull/11

**Full Changelog**: https://github.com/tmathura/antigravity-plugin-cc/commits/v1.0.0
