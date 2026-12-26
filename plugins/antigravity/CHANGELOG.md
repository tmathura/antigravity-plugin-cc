# Changelog

## Antigravity plugin

### 1.0.4

- On a very busy Windows computer, the plugin no longer gives up a stop that is only slow. Before, `/antigravity:cancel`
  and other stops failed when `taskkill` needed more than 5 seconds, and the process kept running. `taskkill` now
  gets up to 12 seconds.

### 1.0.3

- In a long Claude session on Windows, the plugin no longer makes Bash commands fail as too long. Before, it wrote
  its two session variables to Claude Code's env file again at each start, resume, `/clear` and summary. Now the
  file holds each of them once, and the next start also removes the old copies.

### 1.0.2

- On a busy Windows computer, cancel and the end of a Claude session no longer leave a running job process behind
  because Windows did not list it for a moment. The plugin now looks a second time before it takes a process for
  ended. The check of the state lock's owner does the same.

### 1.0.1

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

### 1.0.0

- Initial version of the Antigravity plugin for Claude Code, a port of the Codex plugin 1.0.6.
- Code reviews of your changes: `/antigravity:review` and `/antigravity:adversarial-review`.
- Tasks for `agy`: `/antigravity:rescue`, with `/antigravity:status`, `/antigravity:result` and `/antigravity:cancel`
  for background jobs.
- `/antigravity:setup` checks the install and the sign-in, and turns the optional review gate on or off.

## Codex plugin (upstream)

### 1.0.0

- Initial version of the Codex plugin for Claude Code
