---
kind: "release"
id: 498579150
tag: "v1.0.4"
name: "v1.0.4"
draft: false
prerelease: false
author: "tmathura"
created_at: "2026-12-26T15:41:08Z"
published_at: "2026-12-26T15:49:18Z"
target: "main"
tag_commit: "3c70a5257972d8c70247cb8adc51e16ce8805f73"
url: "https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.4"
---

# Release v1.0.4

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Notes** by `tmathura`, 2026-12-26T15:49:18Z, https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.4

- On a very busy Windows computer, the plugin no longer gives up a stop that is only slow. Before, `/antigravity:cancel`
  and other stops failed when `taskkill` needed more than 5 seconds, and the process kept running. `taskkill` now
  gets up to 12 seconds.


## What's Changed
* [#106] Export the history of #106 by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/121
* [#95] Give a slow taskkill up to 12 seconds on Windows by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/122


**Full Changelog**: https://github.com/tmathura/antigravity-plugin-cc/compare/v1.0.3...v1.0.4
