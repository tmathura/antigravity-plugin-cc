---
description: Check whether the local Antigravity CLI (agy) is ready and optionally toggle the stop-time review gate
argument-hint: '[--enable-review-gate|--disable-review-gate]'
allowed-tools: Bash(node:*)
---

Run:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/antigravity-companion.mjs" setup --json $ARGUMENTS
```

Do not install or update `agy` yourself. It has no npm package. The setup output names the install page or the update step.

Output rules:
- Present the final setup output to the user, with every next step.
- If `agy` is installed but not signed in, preserve the guidance to run `!agy login` and the variable names for the other sign-in routes.
- Never ask the user to paste a key or a credential into the chat.
