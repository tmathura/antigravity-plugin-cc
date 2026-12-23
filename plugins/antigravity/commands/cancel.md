---
description: Cancel an active background Antigravity job in this repository
argument-hint: '[job-id]'
disable-model-invocation: true
allowed-tools: Bash(node:*), Edit(//**/antigravity-text-*/text.txt)
---

Raw slash-command arguments:
`$ARGUMENTS`

Arguments file:
!`node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" args-file`

First write the raw arguments to the arguments file with the `Write` tool, exactly as they are above, without the backticks around them. Write an empty file when there are none.
Never put any part of the raw arguments in a shell command, because the shell would run a `$(...)` in them.

Then run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" cancel --args-file "<arguments file>"
```

Present the full command output to the user.
