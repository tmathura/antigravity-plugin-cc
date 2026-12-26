# Operations

How to look after the plugin's jobs: their states, their files, cancel, clean-up and resume. The
folders are listed in [configuration.md](configuration.md#folders).

## Job states

Each review and each task is a job. `/antigravity:status` shows the jobs of the current Claude session.

```mermaid
stateDiagram-v2
  [*] --> queued: background task
  [*] --> running: foreground review or task
  queued --> running: the worker starts the job
  running --> completed: agy reports success
  running --> failed: agy fails, stops early or starts a tool that the run does not allow
  queued --> failed: the worker cannot start
  queued --> cancelled: /antigravity:cancel
  running --> cancelled: /antigravity:cancel
```

- A background task is written as `queued` before its worker starts. The worker then marks it `running`.
- A background task that cannot start, for example because `agy` is missing or its prompt is too large, is refused
  at once and makes no job. A foreground one becomes a `failed` job.
- A job that is cancelled, or whose Claude session has ended, never starts again.

## Logs and state

Each workspace has one folder in `<plugin data>/state`. In it:

- `state.json` lists the jobs.
- `jobs/<job id>.json` is the full record of a job, with its prompt and its result.
- `jobs/<job id>.log` is the progress log of a job, with its final output.
- `state.json.lock` is held for each change of the state. A process that is killed while it frees the lock of an
  ended process can leave `state.json.lock.reclaim` or `state.json.lock.reclaim.<id>`. These small files are not a
  stuck lock: the plugin goes past them.

`/antigravity:status <job id>` shows the last lines of the log. `/antigravity:result <job id>` shows the stored
result. When the result could not be saved, or the job file cannot be read, it says so and names the log. When
`state.json` cannot be read, the job commands say so and change nothing.

The plugin keeps all queued and running jobs and the 50 newest finished jobs. It deletes the files of older jobs.
When another program holds such a file, the plugin tries again at the next update of a job or setting.
It also keeps a cancelled or failed job whose processes could not all be stopped, until a cancel stops them.

## Cancel

Run `/antigravity:cancel <job id>`. Without a job id, the command cancels the only active job of the current
session. A job whose processes could not be stopped counts as active.

Cancel first marks the job `cancelled`. Then it stops the job's companion process and the `agy` process, with the
children of each, and removes the run folder of the job. On macOS and Linux, a process that does not stop in
5 seconds is killed. On Windows, `taskkill` ends the process at once, and gets up to 12 seconds. If a process
cannot be stopped, cancel says so and keeps the run folder, and you can run `/antigravity:cancel <job id>` again.

After a companion was killed, the system can give its process id to another program. Cancel does not stop that
program, and says so: `PID <n> now belongs to another program, so it was not stopped.` When cancel cannot check who
has the id, it stops nothing for that id, says why, and you can run it again. For a job that version 1.0.0 had
already cancelled, a new cancel can fail each time with "an older version saved it". Then look at that process id.
If it is an `agy` process, end it by hand. If it is another program, leave it. The next cancel after the process has
ended clears the id. A cancel can also fail each time with "it started at about the time of the save". The same
advice applies.

## When a Claude session ends

The plugin stops the session's queued and running jobs in the workspace that Claude is in then, and removes the
session's jobs there with their files, also the finished ones. This takes a few seconds, 11.5 at most, of which
the stops get 10, and goes on after Claude has closed. A process id that now belongs to another program is not stopped. A job in another workspace, such as another worktree, goes on: cancel it from there. A job whose processes could
not be stopped in that time stays in the list as
`cancelled`. Run `/antigravity:cancel <job id>` in a new session to stop it.

## Review gate

Turn it on with `/antigravity:setup --enable-review-gate`, and off with `--disable-review-gate`. The setting is for one
workspace. With the gate on, each time Claude wants to stop, `agy` reviews the last turn. This uses your `agy` quota.

| What happens | Result |
| --- | --- |
| `agy` finds no problem | Claude stops |
| `agy` finds a problem | Claude goes on and gets the reason |
| The review fails, takes more than 14 minutes or gives no clear answer | Claude goes on and gets the reason |
| `agy` is missing or too old, or its version cannot be read | Claude stops, and a note names `/antigravity:setup` |
| The plugin data folder is refused, or `state.json` cannot be read | Claude stops, and a note gives the reason |

The review sees only changes that are not committed. When Claude commits its work in the same turn, the gate does not
review that commit. Use `/antigravity:review --base <branch>` for it.

The review is a job, so `/antigravity:status` shows it. When the gate keeps blocking for a reason that you do not
agree with, turn it off.

## Clean up

- Finished jobs are removed by the plugin, as above. You do not need to delete them.
- `agy` keeps a conversation for each review and each task in the plugin's own `agy` homes
  (`<plugin data>/agy-home/review`, `read` and `write`). A conversation holds the prompt, the answer and the files
  that the run read. It stays there until you delete it. When no job runs, you can delete the whole `agy-home`
  folder. You can then not resume an earlier task. The plugin makes the folder again at the next run.

## Resume a task

`/antigravity:rescue --resume` continues the latest task of the same mode. A read-only task continues only a
read-only task, and a `--write` task only a `--write` task. Use `--fresh` to start a new task. A job shows its
conversation ID, but no command to continue it in a terminal, because `agy` does not find it in your own home.

**Warning:** never start `agy` by hand with the home folder set to one of the plugin's homes. An `agy` that you
start there can save approvals and settings, which later runs of the plugin could read.
