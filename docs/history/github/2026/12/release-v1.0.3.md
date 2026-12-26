---
kind: "release"
id: 498506157
tag: "v1.0.3"
name: "v1.0.3"
draft: false
prerelease: false
author: "tmathura"
created_at: "2026-12-26T14:25:25Z"
published_at: "2026-12-26T14:34:20Z"
target: "main"
tag_commit: "f4f735457bbb8d9df3b2d98c353004d1c46c5326"
url: "https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.3"
---

# Release v1.0.3

Raw copy from GitHub. Do not edit: `npm run history -- export` rewrites this file.

***

**Notes** by `tmathura`, 2026-12-26T14:34:20Z, https://github.com/tmathura/antigravity-plugin-cc/releases/tag/v1.0.3

- In a long Claude session on Windows, the plugin no longer makes Bash commands fail as too long. Before, it wrote
  its two session variables to Claude Code's env file again at each start, resume, `/clear` and summary. Now the
  file holds each of them once, and the next start also removes the old copies.


## What's Changed
* [#101] Export the history of #101 by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/119
* [#106] Write each session variable once to the env file by @tmathura in https://github.com/tmathura/antigravity-plugin-cc/pull/120


**Full Changelog**: https://github.com/tmathura/antigravity-plugin-cc/compare/v1.0.2...v1.0.3
