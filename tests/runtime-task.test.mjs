// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: split out of
// tests/runtime.test.mjs; the task tests run the Antigravity companion against the fake agy CLI.
import fs from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { findJob, readJobs, readTree, resolveStateDir, runCompanion, setUpAgy, waitFor, writeHandoffFile, writeText } from "./agy-helpers.mjs";
import { readFakeAgyRuns, SUCCESS, toolStep } from "./fake-agy-fixture.mjs";
import { git, initGitRepo, makeTempDir, skipFileLinks } from "./helpers.mjs";

const KEY = "AIza-marker-value";
const LIMIT = 128 * 1024;
const GATE = { ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID: "stop-gate-1-abc" };
const WAIT = ["--wait", "--timeout-ms", "60000", "--poll-interval-ms", "100", "--json"];

const FOLDER_NOTE = /\n\nThe working folder is (.+)\. Give the file tools absolute paths\.$/;

// One fake agy, one plugin data folder and one working folder, shared by the companion runs of a test.
function setUpTasks(behavior = "ok", env = {}) {
  const agy = setUpAgy(behavior, env);
  const companion = (args, extraEnv = {}, input = null) =>
    runCompanion(args, { cwd: agy.workspace, env: { ...agy.env, ...extraEnv }, input });
  return {
    ...agy,
    companion,
    runs: () => readFakeAgyRuns(agy.binDir),
    messages: () => readFakeAgyRuns(agy.binDir).map((entry) => JSON.parse(entry.stdin).message.content[0].text),
    prompts() {
      return this.messages().map((text) => text.replace(FOLDER_NOTE, ""));
    },
    // Starts a background task and waits until it has ended.
    async background(args, extraEnv = {}, input = null) {
      const launch = await companion(["task", "--background", "--json", ...args], extraEnv, input);
      assert.equal(launch.status, 0, launch.stderr);
      const { jobId, status } = JSON.parse(launch.stdout);
      assert.equal(status, "queued");
      return JSON.parse((await companion(["status", jobId, ...WAIT])).stdout).job;
    }
  };
}

const valueOf = (run, name) => run.args[run.args.indexOf(name) + 1];
const hasJobs = (agy) => fs.existsSync(path.join(agy.dataDir, "state")) && readJobs(agy).length > 0;

describe("tasks", { concurrency: 6 }, () => {
  test("a missing, old or failing agy fails a task with the setup step, and queues no background job", async () => {
    for (const [behavior, env, expected] of [
      ["ok", { PATH: path.dirname(process.execPath) }, /`agy` is not installed.*\/antigravity:setup/],
      ["ok", { FAKE_AGY_VERSION: "1.5.9" }, /older than 1\.6\.0.*\/antigravity:setup/s],
      ["version-fail", {}, /cannot start/]
    ]) {
      for (const mode of [[], ["--background"]]) {
        const tasks = setUpTasks(behavior);
        Object.assign(tasks.env, env);
        const { status, stderr } = await tasks.companion(["task", ...mode, "fix the bug"]);

        assert.equal(status, 1, stderr);
        assert.match(stderr, expected);
        assert.deepEqual(tasks.runs(), []);
        assert.equal(hasJobs(tasks), mode.length === 0);
      }
    }
  });

  test("a task without a sign-in names the setup command, at once and in a background result", async () => {
    const tasks = setUpTasks("not-signed-in");
    const foreground = await tasks.companion(["task", "fix the bug"]);
    assert.equal(foreground.status, 1);
    assert.match(foreground.stdout, /\/antigravity:setup/);

    const job = await tasks.background(["fix the bug"]);
    assert.equal(job.status, "failed");
    assert.match((await tasks.companion(["result", job.id])).stdout, /\/antigravity:setup/);
  });

  test("the JSON output of a failed task gives its reason, and a finished one gives none", async () => {
    const failed = await setUpTasks("cut-off").companion(["task", "--json", "look at it"]);
    assert.equal(failed.status, 1);
    assert.match(JSON.parse(failed.stdout).failureMessage, /connection lost/);

    const done = await setUpTasks().companion(["task", "--json", "look at it"]);
    assert.equal(done.status, 0, done.stderr);
    assert.equal(JSON.parse(done.stdout).failureMessage, null);
  });

  test("a task is read-only, --write gives the write profile, and a step outside the profile stops the run", async () => {
    const write = toolStep("write_file", "{cwd}/a.txt");
    for (const [args, step, profile, refusal] of [
      [[], write, "read", /write_file/],
      [["--write"], write, "write", null],
      [["--write"], toolStep("run_command"), "write", /run_command/],
      [["--write"], toolStep("write_file", "{cwd}/.agents/hooks.json"), "write", /\.agents/],
      [["--write"], toolStep("edit_file", "{cwd}/sub/AGENTS.md"), "write", /AGENTS\.md/]
    ]) {
      const label = `${args} ${JSON.stringify(step)}`;
      const tasks = setUpTasks({ actions: [step, SUCCESS, ...(refusal ? [{ hang: true }] : [])] });
      const { status, stdout } = await tasks.companion(["task", ...args, "fix the bug"]);

      assert.equal(status, refusal ? 1 : 0, label);
      if (refusal) {
        assert.match(stdout, refusal, label);
      }
      const [agyRun] = tasks.runs();
      assert.equal(valueOf(agyRun, "--agent"), `antigravity-${profile}`);
      assert.equal(agyRun.env.HOME, path.join(tasks.dataDir, "agy-home", profile));
      assert.equal(readJobs(tasks)[0].write, profile === "write");
      // agy refuses a relative path, so the message must name the folder.
      assert.equal(fs.realpathSync.native(tasks.messages()[0].match(FOLDER_NOTE)[1]), fs.realpathSync.native(agyRun.cwd));
      assert.deepEqual(tasks.runFolders(), []);
    }
  });

  test("a task that fails after agy answered says so, in its output and in its stored result", async () => {
    const tasks = setUpTasks({ actions: [{ result: { status: "SUCCESS", response: "Partial answer." } }, toolStep("run_command"), { hang: true }] });
    const { status, stdout } = await tasks.companion(["task", "look at it"]);

    assert.equal(status, 1);
    const failure = /^Partial answer\.\n\nThe Antigravity run failed: .*run_command/;
    assert.match(stdout, failure);
    const [job] = readJobs(tasks);
    assert.equal(job.status, "failed");
    assert.match((await tasks.companion(["result", job.id])).stdout, failure);
  });

  test("a repo with agy customizations and a relative credential path refuse a task", async () => {
    const custom = setUpTasks();
    initGitRepo(custom.workspace);
    fs.mkdirSync(path.join(custom.workspace, ".agents"));
    const refused = await custom.companion(["task", "fix the bug"]);
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /\.agents/);
    assert.deepEqual(custom.runs(), []);

    for (const name of ["GOOGLE_APPLICATION_CREDENTIALS", "CLOUDSDK_CONFIG"]) {
      const tasks = setUpTasks("ok", { AGY_ADC_AUTH: "true", [name]: "creds/adc.json" });
      const { status, stderr } = await tasks.companion(["task", "--background", "fix the bug"]);
      assert.equal(status, 1);
      assert.match(stderr, new RegExp(name));
      assert.equal(hasJobs(tasks), false);
    }
  });

  test("--model and --effort reach agy, and an unknown effort starts nothing", async () => {
    const tasks = setUpTasks();
    const result = await tasks.companion(["task", "--model", "gemini-4-neon-high", "--effort", "HIGH", "fix the bug"]);
    assert.equal(result.status, 0, result.stderr);
    const [agyRun] = tasks.runs();
    assert.deepEqual([valueOf(agyRun, "--model"), valueOf(agyRun, "--effort")], ["gemini-4-neon-high", "high"]);

    for (const effort of ["none", "minimal", "max"]) {
      const bad = await tasks.companion(["task", "--effort", effort, "fix the bug"]);
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, new RegExp(`Unsupported reasoning effort "${effort}"\\. Use one of: low, medium, high, xhigh\\.`));
    }
    assert.equal(tasks.runs().length, 1);
  });

  test("a prompt with quotes stays as it is, from an argument, a file and stdin", async () => {
    const prompt = 'Add the line "// Checked." to math.js. Don\'t change C:\\src\\other.js.';
    const tasks = setUpTasks();
    writeText(path.join(tasks.workspace, "prompt.md"), prompt);
    await tasks.companion(["task", "--fresh", prompt]);
    await tasks.companion(["task", "--prompt-file", "prompt.md"]);
    await tasks.companion(["task"], {}, prompt);
    assert.equal((await tasks.background([prompt])).status, "completed");

    assert.deepEqual(tasks.prompts(), [prompt, prompt, prompt, prompt]);
    const empty = await tasks.companion(["task"]);
    assert.equal(empty.status, 1);
    assert.match(empty.stderr, /Provide a prompt/);
  });

  test("a prompt that is the only argument keeps its flags and line breaks", async () => {
    const tasks = setUpTasks();
    const prompt = "Explain why --write is ignored,\nand why git commit -m fails. Do not edit.";
    const other = `--help says nothing. ${prompt}`;
    assert.equal((await tasks.companion(["task", prompt])).status, 0);
    assert.equal((await tasks.companion(["task", other])).status, 0);

    assert.deepEqual(tasks.prompts(), [prompt, other]);
    assert.deepEqual(tasks.runs().map((entry) => valueOf(entry, "--agent")), ["antigravity-read", "antigravity-read"]);
    assert.ok(tasks.runs().every((entry) => !entry.args.includes("--model")));
  });

  test("a prompt file of the plugin is removed, also when the task is refused, and one of the user stays", async () => {
    const tasks = setUpTasks();
    const options = { cwd: tasks.workspace, env: tasks.env };
    const prompt = 'Explain "$(id)" and\n`--write`.';
    const own = writeText(path.join(tasks.workspace, "prompt.md"), prompt);
    for (const [args, expected] of [[[], 0], [["--effort", "low", "--resume", "--fresh"], 1]]) {
      const file = await writeHandoffFile(options, prompt);
      assert.equal((await tasks.companion(["task", ...args, "--prompt-file", file])).status, expected);
      assert.ok(!fs.existsSync(path.dirname(file)));
    }
    assert.equal((await tasks.companion(["task", "--prompt-file", own])).status, 0);
    assert.ok(fs.existsSync(own));
    assert.deepEqual(tasks.prompts(), [prompt, prompt]);
  });

  test("setup and the job commands take their options and job id from a file", async () => {
    const tasks = setUpTasks();
    const options = { cwd: tasks.workspace, env: tasks.env };
    const job = await tasks.background(["fix the bug"]);
    const fromFile = async (args, text) => tasks.companion([...args, "--args-file", await writeHandoffFile(options, text)]);

    assert.equal(JSON.parse((await fromFile(["status"], `${job.id} --json`)).stdout).job.id, job.id);
    assert.match((await fromFile(["status"], "")).stdout, new RegExp(job.id));
    assert.match((await fromFile(["result"], job.id)).stdout, /Antigravity conversation ID/);
    assert.match((await fromFile(["cancel"], "$(id)")).stderr, /\$\(id\)/);
    assert.equal(JSON.parse((await fromFile(["setup", "--json"], "--enable-review-gate")).stdout).reviewGateEnabled, true);
  });

  test("a prompt above the limit is refused with its size, before a background job is queued", async () => {
    const tasks = setUpTasks();
    writeText(path.join(tasks.workspace, "prompt.md"), "x".repeat(LIMIT));
    for (const mode of [["--background"], []]) {
      const { status, stderr } = await tasks.companion(["task", ...mode, "--prompt-file", "prompt.md"]);
      assert.equal(status, 1);
      assert.match(stderr, /The task prompt is 129 KiB; the limit is 128 KiB\./);
      assert.equal(hasJobs(tasks), mode.length === 0);
    }
    assert.deepEqual(tasks.runs(), []);
  });

  test("resume continues the last task of the same mode, and never one of the other mode", async () => {
    for (const [mode, other] of [[[], ["--write"]], [["--write"], []]]) {
      const tasks = setUpTasks();
      const none = await tasks.companion(["task", ...mode, "--resume-last"]);
      assert.equal(none.status, 1);
      assert.match(none.stderr, /No previous Antigravity task thread was found for this repository\..*use --fresh/);
      assert.equal((await tasks.companion(["task", ...mode, "first"])).status, 0);

      const crossed = await tasks.companion(["task", ...other, "--resume", "next step"]);
      assert.equal(crossed.status, 1);
      assert.match(crossed.stderr, /use --fresh/);
      assert.equal(tasks.runs().length, 1);

      const resumed = await tasks.companion(["task", ...mode, "--resume", "next step"]);
      assert.equal(resumed.status, 0, resumed.stderr);
      const [first, second] = tasks.runs();
      assert.ok(!first.args.includes("--conversation"));
      assert.equal(valueOf(second, "--conversation"), "fake-conversation");
      assert.equal(valueOf(second, "--agent"), valueOf(first, "--agent"));
      assert.equal(tasks.prompts()[1], "next step");
    }
  });

  test("a resume and the resume candidate skip a newer review gate task", async () => {
    const tasks = setUpTasks({ actions: [{ result: { ...SUCCESS.result, conversation_id: "gate-conversation" } }] });
    assert.equal((await tasks.companion(["task", "gate"], GATE)).status, 0);
    assert.equal((await tasks.companion(["task", "--resume-last"])).status, 1);
    assert.equal(JSON.parse((await tasks.companion(["task-resume-candidate", "--json"])).stdout).available, false);

    assert.equal((await tasks.companion(["task", "--write", "first"])).status, 0);
    assert.equal((await tasks.companion(["task", "gate"], GATE)).status, 0);
    const { available, candidate } = JSON.parse((await tasks.companion(["task-resume-candidate", "--json"])).stdout);
    assert.deepEqual([available, candidate.write, candidate.status, candidate.summary], [true, true, "completed", "OK"]);
  });

  test("a review gate task gets the review profile, the gate's time limit and its context files", async () => {
    const tasks = setUpTasks("ok", { ...GATE, GEMINI_API_KEY: KEY });
    const context = path.join(tasks.dataDir, "runs", GATE.ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID, "context");
    writeText(path.join(context, "staged.patch"), `+key ${KEY}\n`);
    writeText(path.join(context, "folder", "inner.txt"), "inner");
    if (!skipFileLinks) {
      fs.symlinkSync(writeText(path.join(makeTempDir(), "secret.txt"), "secret"), path.join(context, "link.txt"));
    }
    const prompt = "Review this. {{CONTEXT_FILES}}";
    const { status, stderr } = await tasks.companion(["task", "--write", "--context-dir", context, prompt]);

    assert.equal(status, 0, stderr);
    const [agyRun] = tasks.runs();
    assert.equal(valueOf(agyRun, "--agent"), "antigravity-review");
    assert.equal(valueOf(agyRun, "--print-timeout"), "780s");
    assert.deepEqual(Object.keys(agyRun.files), ["staged.patch"]);
    assert.equal(Buffer.from(agyRun.files["staged.patch"], "base64").toString(), "+key [GEMINI_API_KEY]\n");
    const sent = tasks.prompts()[0];
    assert.ok(sent.startsWith(`${prompt}\n\n`), sent);
    assert.ok(sent.endsWith(`- ${path.join(agyRun.cwd, "staged.patch")}`), sent);
  });

  test("context files whose names do not fit are named through one list file", async () => {
    const tasks = setUpTasks("ok", GATE);
    const context = path.join(tasks.dataDir, "runs", GATE.ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID, "context");
    const names = Array.from({ length: 20 }, (_, index) => `${String(index).padStart(2, "0")}.patch`);
    names.forEach((name) => writeText(path.join(context, name), name));
    writeText(path.join(tasks.workspace, "prompt.md"), "x".repeat(LIMIT - 1000));
    const { status, stderr } = await tasks.companion(["task", "--context-dir", context, "--prompt-file", "prompt.md"]);

    assert.equal(status, 0, stderr);
    const [agyRun] = tasks.runs();
    assert.ok(Buffer.byteLength(agyRun.stdin) <= LIMIT);
    assert.ok(tasks.prompts()[0].includes(path.join(agyRun.cwd, "patches.txt")));
    const list = Buffer.from(agyRun.files["patches.txt"], "base64").toString();
    assert.deepEqual(list.trim().split("\n").sort(), names.map((name) => `- ${path.join(agyRun.cwd, name)}`));
  });

  test("--context-dir is refused outside a review gate run and outside its folder", async () => {
    const tasks = setUpTasks();
    const runs = path.join(tasks.dataDir, "runs");
    const context = path.join(runs, GATE.ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID, "context");
    fs.mkdirSync(context, { recursive: true });
    fs.mkdirSync(path.join(runs, "other", "context"), { recursive: true });
    for (const [dir, env, expected] of [
      [context, {}, /only for the review gate/],
      [tasks.workspace, GATE, /not in the context folder/],
      [path.join(runs, "other", "context"), GATE, /not in the context folder/],
      [context, { ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID: ".." }, /cannot be used as a folder name/],
      [context, { ANTIGRAVITY_COMPANION_STOP_GATE_RUN_ID: "a/b" }, /cannot be used as a folder name/]
    ]) {
      const { status, stderr } = await tasks.companion(["task", "--context-dir", dir, "look"], env);
      assert.equal(status, 1);
      assert.match(stderr, expected);
    }
    assert.deepEqual(tasks.runs(), []);
  });

  test("the API key in a background prompt is in no stored file and no message, and no model is made up", async () => {
    const tasks = setUpTasks("ok", { GEMINI_API_KEY: KEY });
    writeText(path.join(tasks.workspace, "prompt.md"), `file ${KEY}`);
    for (const [args, input] of [[[`argument ${KEY}`], null], [["--prompt-file", "prompt.md"], null], [[], `stdin ${KEY}`]]) {
      assert.equal((await tasks.background(args, {}, input)).status, "completed");
    }

    assert.deepEqual(tasks.prompts(), ["argument", "file", "stdin"].map((name) => `${name} [GEMINI_API_KEY]`));
    assert.ok(tasks.runs().every((entry) => !entry.args.includes("--model")));
    const files = Object.entries(readTree(resolveStateDir(tasks)));
    assert.ok(files.some(([name]) => name.endsWith(".log")));
    for (const [name, text] of files) {
      assert.ok(!text.includes(KEY), name);
    }
  });

  test("a background task completes, and status and result show it with no resume command", async () => {
    for (const mode of [[], ["--write"]]) {
      const tasks = setUpTasks({ actions: [{ result: { status: "SUCCESS", response: "## Result\n\nFixed the guard." } }] });
      const job = await tasks.background([...mode, "fix the bug"]);
      assert.equal(job.status, "completed");
      assert.equal(job.summary, "Fixed the guard.");
      assert.deepEqual([job.pid, job.agyPid, job.runDir, job.kindLabel], [null, null, null, "rescue"]);
      assert.deepEqual(tasks.runFolders(), []);

      const report = (await tasks.companion(["status"])).stdout;
      assert.match(report, /^# Antigravity Status\n/);
      assert.ok(report.includes(job.id));
      const result = await tasks.companion(["result", job.id]);
      assert.equal(result.stdout, "## Result\n\nFixed the guard.\n\nAntigravity conversation ID: fake-conversation\n");
    }
  });

  test("a --write task runs in a git worktree", async () => {
    const tasks = setUpTasks();
    const repo = makeTempDir();
    initGitRepo(repo);
    git(repo, "commit", "-q", "--allow-empty", "-m", "init");
    git(repo, "worktree", "add", "-q", path.join(tasks.workspace, "tree"));
    const { status, stderr } = await tasks.companion(["task", "--write", "--cwd", "tree", "fix the bug"]);
    assert.equal(status, 0, stderr);
    assert.equal(path.basename(tasks.runs()[0].cwd), "tree");
  });

  test("status shows only the jobs of the current Claude session", async () => {
    const tasks = setUpTasks();
    const session = (id) => ({ ANTIGRAVITY_COMPANION_SESSION_ID: id });
    for (const id of ["session-a", "session-b"]) {
      assert.equal((await tasks.companion(["task", `task for ${id}`], session(id))).status, 0);
    }
    const listed = async (env) => {
      const report = JSON.parse((await tasks.companion(["status", "--json"], env)).stdout);
      return [report.latestFinished, ...report.recent, ...report.running].filter(Boolean).map((job) => job.sessionId);
    };
    assert.deepEqual(await listed(session("session-a")), ["session-a"]);
    assert.deepEqual(await listed(session("session-b")), ["session-b"]);
    assert.equal((await listed({})).length, 2);
  });
});
