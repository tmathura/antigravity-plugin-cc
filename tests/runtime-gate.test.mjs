// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: split out of
// tests/runtime.test.mjs; the Stop gate tests run the plugin's hook against the fake agy CLI.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { describe, test } from "node:test";
import { pathToFileURL } from "node:url";

import { GATE_HOOK, IS_WINDOWS, isAlive, readJobs, readTree, resolveStateDir, runCompanion, runScript, setUpAgy, waitFor, withEnv, writeText } from "./agy-helpers.mjs";
import { readFakeAgyCalls, readFakeAgyRuns, SUCCESS, toolStep } from "./fake-agy-fixture.mjs";
import { git, initGitRepo, makeTempDir, run } from "./helpers.mjs";

const KEY = "AIza-marker-value";
const LIMIT = 128 * 1024;
const ALLOW = { FAKE_AGY_ANSWER: "ALLOW: nothing to fix" };
const HANG_WITH_CHILD = { actions: [{ hold: "closed" }, { hang: true }] };
const EDITED = { last_assistant_message: "Edited src/app.js." };
const TIMED_OUT =
  "The stop-time Antigravity review task timed out after 14 minutes. Run /antigravity:review --wait manually or bypass the gate.";
const answer = (response) => ({ result: { ...SUCCESS.result, response } });

function addRepo(dir) {
  initGitRepo(dir);
  writeText(path.join(dir, "src", "app.js"), "export const value = 1;\n");
  git(dir, "add", ".");
  git(dir, "commit", "-m", "init");
  writeText(path.join(dir, "src", "app.js"), "export const value = items[0].id;\n");
}

// One fake agy, one plugin data folder and one repo with a change, with the gate turned on.
async function setUpGate(behavior = "ok", { env = ALLOW, repo = true, enable = true } = {}) {
  const agy = setUpAgy(behavior, env);
  if (repo) {
    addRepo(agy.workspace);
  }
  if (enable) {
    const setup = await runCompanion(["setup", "--enable-review-gate", "--json"], {
      cwd: agy.workspace,
      env: { ...agy.env, FAKE_AGY_BEHAVIOR: "ok", AGY_ADC_AUTH: "" }
    });
    assert.equal(setup.status, 0, setup.stderr);
  }
  const callsBefore = readFakeAgyCalls(agy.binDir).length;
  const runs = () => readFakeAgyRuns(agy.binDir);
  return {
    ...agy,
    runs,
    calls: () => readFakeAgyCalls(agy.binDir).slice(callsBefore).map((call) => call.args.join(" ")),
    prompt: () => JSON.parse(runs().at(-1).stdin).message.content[0].text,
    gate: (input = EDITED, extraEnv = {}) =>
      runScript(GATE_HOOK, [], {
        cwd: agy.workspace,
        env: { ...agy.env, ...extraEnv },
        input: JSON.stringify({ cwd: agy.workspace, ...input })
      })
  };
}

const gateJob = (agy) => {
  try {
    return readJobs(agy).find((job) => job.stopGateRunId) ?? null;
  } catch {
    return null;
  }
};

function assertBlocks(result, reason) {
  assert.equal(result.status, 0, result.stderr);
  const decision = JSON.parse(result.stdout);
  assert.equal(decision.decision, "block");
  assert.match(decision.reason, reason);
}

function assertAllows(result) {
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
}

// The hook's own function, run in this process so a test can use a short limit or a stand-in for a stop.
const withGate = (agy, fn) => withEnv(agy.env, async () => fn(await import(pathToFileURL(GATE_HOOK).href)));

describe("the review gate", { concurrency: 6 }, () => {
  test("the gate is off by default and runs nothing", async () => {
    const agy = await setUpGate("ok", { enable: false });

    assertAllows(await agy.gate());

    assert.deepEqual(agy.calls(), []);
  });

  test("the gate lets Claude stop on ALLOW, with a 100 KB message, the diff in the prompt and the review profile", async () => {
    const agy = await setUpGate();
    // An agy hook of the repo must not run.
    const marker = path.join(makeTempDir(), "hook-ran");
    const script = writeText(path.join(makeTempDir(), "hook.cjs"), `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "")`);
    writeText(path.join(agy.workspace, ".agents", "hooks.json"), JSON.stringify({ SessionStart: [{ command: `node "${script}"` }] }));
    // Far past the Windows command-line limit of about 32 KB. A placeholder in it is only text.
    const message = `Edited src/app.js. {{REVIEW_INPUT}} {{CONTEXT_FILES}} ${"x".repeat(100 * 1024)} END`;

    // The companion export of another session must not win over Claude's own CLAUDE_PLUGIN_DATA.
    assertAllows(await agy.gate({ last_assistant_message: message }, { ANTIGRAVITY_COMPANION_PLUGIN_DATA: makeTempDir() }));

    const [agyRun] = agy.runs();
    assert.ok(agyRun.args.includes("antigravity-review"));
    assert.deepEqual(agyRun.files, {});
    assert.ok(agy.prompt().includes(`Previous Claude response:\n${message}\n`));
    assert.match(agy.prompt(), /\+export const value = items\[0\]\.id;/);
    assert.equal(fs.existsSync(marker), false);
    assert.equal(gateJob(agy).status, "completed");
    assert.deepEqual(agy.runFolders(), []);
  });

  test("the gate blocks on BLOCK, on any other answer and on a run that breaks a rule", async () => {
    const allow = answer("ALLOW: fine");
    for (const [name, behavior, env, reason] of [
      ["block", "ok", { FAKE_AGY_ANSWER: "BLOCK: the guard is missing\nMore." }, /still need fixes before ending the session: the guard is missing$/],
      ["other answer", "ok", { FAKE_AGY_ANSWER: "Looks fine." }, /returned an unexpected answer/],
      ["no answer", "ok", { FAKE_AGY_ANSWER: "" }, /review task (failed|returned no final output)/],
      ["failed run", { actions: [{ err: "connection lost" }, { exit: 3 }] }, {}, /review task failed: .*connection lost/s],
      ["signed out", "not-signed-in", {}, /review task failed: .*\/antigravity:setup/s],
      ["a tool after the answer", { actions: [allow, toolStep("run_command")] }, {}, /review task failed: /],
      ["a second answer", { actions: [answer("BLOCK: no"), allow] }, {}, /^(?!.*nothing).*(review task failed|the session: no)/s],
      ["an unknown event before the answer", { actions: [{ event: { event: "other" } }, allow] }, {}, /review task failed: /],
      ["an unknown event after the answer", { actions: [allow, { event: { event: "other" } }] }, {}, /review task failed: /]
    ]) {
      const agy = await setUpGate(behavior, { env });

      const result = await agy.gate();

      assert.notEqual(result.stdout, "", name);
      assertBlocks(result, reason);
      assert.deepEqual(agy.runFolders(), [], name);
    }
  });

  test("an agy that is missing, too old or cannot tell its version gives a setup note and lets Claude stop", async () => {
    for (const [behavior, env, detail] of [
      ["ok", { PATH: path.dirname(process.execPath) }, "not found"],
      ["ok", { FAKE_AGY_VERSION: "1.5.0" }, "1.5.0 is not supported"],
      ["version-fail", {}, "Could not run"],
      ["version-stderr", {}, "Could not read"]
    ]) {
      const agy = await setUpGate(behavior);

      const result = await agy.gate(EDITED, env);

      assertAllows(result);
      assert.ok(result.stderr.startsWith("Antigravity is not set up for the review gate. "), result.stderr);
      assert.ok(result.stderr.includes(detail), result.stderr);
      assert.match(result.stderr, /\. Run \/antigravity:setup\.\n$/);
      assert.deepEqual(agy.runs(), []);
    }
  });

  test("a customization above the run folder and a relative credential path block, and nothing but the version check starts", async () => {
    const customized = await setUpGate();
    [".git", ".agents"].forEach((name) => fs.mkdirSync(path.join(customized.dataDir, name)));
    assertBlocks(await customized.gate(), /\.agents can make `agy` run programs.*\/antigravity:setup/s);
    assert.deepEqual(customized.calls(), []);

    const adc = await setUpGate("ok", { env: { ...ALLOW, AGY_ADC_AUTH: "true" } });
    for (const name of ["GOOGLE_APPLICATION_CREDENTIALS", "CLOUDSDK_CONFIG"]) {
      assertBlocks(await adc.gate(EDITED, { [name]: "creds" }), new RegExp(`${name} must be a full path.*/antigravity:setup`, "s"));
    }
    assert.ok(adc.calls().every((args) => args === "--version"), adc.calls().join());
  });

  test("a refused plugin data folder or a damaged state gives a note, blocks nothing and writes nothing", async () => {
    const agy = await setUpGate();
    const inside = path.join(agy.workspace, "plugin-data");
    const linked = makeTempDir();
    // A junction needs no extra rights on Windows.
    fs.symlinkSync(makeTempDir(), path.join(linked, "runs"), IS_WINDOWS ? "junction" : "dir");
    const stateFile = path.join(resolveStateDir(agy), "state.json");
    for (const [dataDir, expected] of [
      [`relative-${KEY}`, /must be a full path, but it is "relative-\[GEMINI_API_KEY\]"/],
      [inside, /overlap/],
      [linked, /is a link to another folder/],
      [agy.dataDir, /Cannot read the job state/]
    ]) {
      if (dataDir === agy.dataDir) {
        fs.writeFileSync(stateFile, "{ not json");
      }
      const result = await agy.gate(EDITED, { CLAUDE_PLUGIN_DATA: dataDir, GEMINI_API_KEY: KEY });

      assertAllows(result);
      assert.match(result.stderr, /^The review gate did not run\. /);
      assert.match(result.stderr, expected);
    }
    assert.equal(fs.existsSync(path.join(agy.workspace, `relative-${KEY}`)), false);
    assert.equal(fs.existsSync(inside), false);
    assert.deepEqual(fs.readdirSync(linked), ["runs"]);
    assert.deepEqual(agy.calls(), []);
  });

  test("a change that does not fit goes to agy as files, and stale gate folders go", async () => {
    const small = (repo) => {
      for (let index = 0; index < 20; index += 1) {
        writeText(path.join(repo, `new-${index}.txt`), `${"line\n".repeat(2000)}CHANGE-END\n`);
      }
    };
    for (const [name, change, count] of [
      ["many small files", small, 21],
      ["one large new file", (repo) => writeText(path.join(repo, "big.txt"), `${"x".repeat(150 * 1024)}\nCHANGE-END\n`), 2]
    ]) {
      const agy = await setUpGate();
      change(agy.workspace);
      const runsDir = path.join(agy.dataDir, "runs");
      const ended = path.join(runsDir, `stop-gate-${run(process.execPath, ["-e", ""]).pid}-old1`);
      const live = path.join(runsDir, `stop-gate-${process.pid}-live1`);
      [ended, live].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));

      assertAllows(await agy.gate());

      const { files, cwd } = agy.runs().at(-1);
      const patches = Object.keys(files).filter((file) => file.endsWith(".patch"));
      assert.equal(patches.length, count, name);
      const summary = Buffer.from(files["summary.txt"], "base64").toString();
      patches.forEach((file) => assert.ok(summary.includes(`- ${file} (`), summary));
      assert.ok(agy.prompt().includes(`- ${path.join(cwd, "summary.txt")}`));
      assert.ok(agy.prompt().includes("Previous Claude response:\nEdited src/app.js."));
      assert.equal(agy.prompt().includes("CHANGE-END"), false);
      assert.deepEqual(agy.runFolders(), [path.basename(live)], name);
    }
  });

  test("a message that does not fit goes to agy as a file, also when only its JSON form is too long, and outside git", async () => {
    for (const [message, repo] of [
      ["m".repeat(LIMIT + 1), true],
      ['"\\\n'.repeat(LIMIT / 5), true],
      ["m".repeat(LIMIT + 1), false]
    ]) {
      const agy = await setUpGate("ok", { repo });

      assertAllows(await agy.gate({ last_assistant_message: message }));

      const agyRun = agy.runs().at(-1);
      assert.ok(Buffer.byteLength(agyRun.stdin) <= LIMIT);
      assert.equal(Buffer.from(agyRun.files["claude-response.txt"], "base64").toString(), message.trim());
      assert.ok(agy.prompt().includes(path.join(agyRun.cwd, "claude-response.txt")));
      assert.equal(agy.prompt().includes("is not a Git repository"), !repo);
    }
  });

  test("the API key is in no context file, no job file and no message, and no binary patch goes out", async () => {
    const agy = await setUpGate("ok", { env: { ...ALLOW, GEMINI_API_KEY: KEY } });
    writeText(path.join(agy.workspace, ".env"), `GEMINI_API_KEY=${KEY}\n${"x".repeat(150 * 1024)}\n`);
    fs.writeFileSync(path.join(agy.workspace, "image.bin"), Buffer.from([0, 1, 2, 3, 0, 255]));
    git(agy.workspace, "add", "image.bin");

    assertAllows(await agy.gate({ last_assistant_message: `${KEY} ${"m".repeat(LIMIT)}` }));

    const { files, stdin } = agy.runs().at(-1);
    const sent = [stdin, ...Object.values(files).map((file) => Buffer.from(file, "base64").toString("latin1"))];
    const stored = Object.values(readTree(resolveStateDir(agy)));
    assert.ok(sent.some((text) => text.includes("GEMINI_API_KEY=[GEMINI_API_KEY]")));
    for (const text of [...sent, ...stored]) {
      assert.equal(text.includes(KEY), false);
      assert.equal(text.includes("GIT binary patch"), false);
    }
  });

  test("the gate blocks when git fails in a repository", async () => {
    for (const breakRepo of [
      (repo) => fs.writeFileSync(path.join(repo, ".git", "index"), "not an index"),
      (repo) => {
        fs.rmSync(path.join(repo, ".git"), { recursive: true, force: true });
        fs.writeFileSync(path.join(repo, ".git"), "gitdir: missing-folder\n");
      }
    ]) {
      const agy = await setUpGate();
      breakRepo(agy.workspace);
      // A subfolder still finds the setting of the whole repository.
      assertBlocks(await agy.gate({ ...EDITED, cwd: path.join(agy.workspace, "src") }), /^The stop-time Antigravity review task failed: /);
      assert.deepEqual(agy.runs(), []);
    }
  });
});

test("a context file that cannot be written blocks the stop with the reason, starts no agy and leaves no file", async (t) => {
  const agy = await setUpGate();
  writeText(path.join(agy.workspace, "big.txt"), `${"x".repeat(150 * 1024)}\n`);
  await withGate(agy, async ({ runStopReview }) => {
    const original = fs.writeFileSync;
    t.mock.method(fs, "writeFileSync", (file, ...args) => {
      if (String(file).endsWith("summary.txt")) {
        original(file, "part");
        throw Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
      }
      return original(file, ...args);
    });
    await assert.rejects(runStopReview(agy.workspace, EDITED), /ENOSPC/);
  });
  assert.deepEqual(agy.runs(), []);
  assert.deepEqual(agy.runFolders(), []);
});

test("the whole hook, with a short limit, blocks as timed out and leaves no process and no folder, also after an ALLOW", async () => {
  for (const behavior of [HANG_WITH_CHILD, { actions: [{ hold: "closed" }, { sleep: 5500 }, answer("ALLOW: fine"), { hang: true }] }]) {
    const agy = await setUpGate(behavior, { env: {} });
    const script = writeText(
      path.join(makeTempDir(), "gate.mjs"),
      `import { main } from ${JSON.stringify(pathToFileURL(GATE_HOOK).href)};\nawait main({ timeoutMs: 8000 });\n`
    );
    const result = await runScript(script, [], { cwd: agy.workspace, env: agy.env, input: JSON.stringify({ cwd: agy.workspace, ...EDITED }) });

    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { decision: "block", reason: TIMED_OUT });
    const job = gateJob(agy);
    assert.deepEqual([job.status, job.pid, job.agyPid], ["cancelled", null, null]);
    await waitFor(() => agy.runs().flatMap((entry) => [entry.pid, entry.child]).every((pid) => !isAlive(pid)));
    assert.deepEqual(agy.runFolders(), []);
  }
});

test("a gate that stops its run cancels the job, also when the companion's stop fails or the companion saved it as failed", async () => {
  for (const [stopBy, timeoutMs, reason] of [
    ["limit", 8000, "The stop-time review timed out."],
    ["signal", 60000, "The stop-time review was stopped."]
  ]) {
    const agy = await setUpGate(HANG_WITH_CHILD, { env: {} });
    await withGate(agy, async ({ runStopReview }) => {
      const { updateState } = await import("../plugins/antigravity/scripts/lib/state.mjs");
      const { terminateProcessTree } = await import("../plugins/antigravity/scripts/lib/process.mjs");
      const terminateImpl = async (pid) => {
        if (stopBy === "limit") {
          throw new Error("taskkill failed");
        }
        await terminateProcessTree(pid);
        // Stands in for a companion that saves its job as failed while it is being stopped.
        updateState(agy.workspace, (state) => {
          Object.assign(state.jobs.find((entry) => entry.stopGateRunId), { status: "failed", pid: null, agyPid: null });
        });
      };
      const pending = runStopReview(agy.workspace, EDITED, { timeoutMs, terminateImpl });
      await waitFor(() => gateJob(agy)?.agyPid && agy.runs()[0]?.child, 30000);
      const pids = [gateJob(agy).pid, agy.runs()[0].pid, agy.runs()[0].child];
      if (stopBy === "signal") {
        process.emit("SIGTERM", "SIGTERM");
      }
      const review = await pending;

      assert.equal(review.ok, false);
      if (stopBy === "limit") {
        assert.match(review.reason, /timed out after 14 minutes\. taskkill failed Run/);
      }
      await waitFor(() => pids.every((pid) => !isAlive(pid)));
      const job = gateJob(agy);
      assert.deepEqual([job.status, job.errorMessage, job.pid, job.agyPid], ["cancelled", reason, null, null]);
    });
  }
});

test("a gate whose companion is killed outright cancels its job, stops agy and its child, and blocks", async () => {
  const agy = await setUpGate(HANG_WITH_CHILD, { env: {} });
  await withGate(agy, async ({ runStopReview }) => {
    const pending = runStopReview(agy.workspace, EDITED, { timeoutMs: 60000 });
    await waitFor(() => gateJob(agy)?.agyPid && agy.runs()[0]?.child, 30000);
    process.kill(gateJob(agy).pid, "SIGKILL");
    const review = await pending;

    assert.equal(review.ok, false);
    assert.match(review.reason, /^The stop-time Antigravity review task failed/);
    // On Windows, agy ends with its killed companion, and nothing can find the child that agy left.
    if (IS_WINDOWS) {
      process.kill(agy.runs()[0].child);
    }
    await waitFor(() => [agy.runs()[0].pid, agy.runs()[0].child].every((pid) => !isAlive(pid)));
    const job = gateJob(agy);
    assert.deepEqual([job.status, job.agyPid], ["cancelled", null]);
    assert.equal(job.errorMessage, "The stop-time review's companion ended before its job did.");
  });
});

test(
  "a hook that gets SIGTERM stops its companion, agy and its child",
  { skip: IS_WINDOWS && "Windows has no SIGTERM that a process can handle" },
  async () => {
    const agy = await setUpGate(HANG_WITH_CHILD, { env: {} });
    const hook = spawn(process.execPath, [GATE_HOOK], { cwd: agy.workspace, env: agy.env, stdio: ["pipe", "ignore", "ignore"] });
    const exited = new Promise((resolve) => hook.on("exit", resolve));
    hook.stdin.end(JSON.stringify({ cwd: agy.workspace, ...EDITED }));
    await waitFor(() => gateJob(agy)?.agyPid && agy.runs()[0]?.child, 30000);
    const pids = [gateJob(agy).pid, agy.runs()[0].pid, agy.runs()[0].child];

    hook.kill("SIGTERM");

    assert.equal(await exited, 143);
    await waitFor(() => pids.every((pid) => !isAlive(pid)));
    assert.deepEqual([gateJob(agy).status, gateJob(agy).errorMessage], ["cancelled", "The stop-time review was stopped."]);
    assert.deepEqual(agy.runFolders(), []);
  }
);
