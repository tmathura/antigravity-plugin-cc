// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: not in upstream; from
// tests/copilot.test.mjs; tests the agy adapter against the fake agy CLI.
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAgyArgs,
  buildAgyEnv,
  buildRunSettings,
  checkInit,
  checkResult,
  checkStep,
  ensureAgyAvailable,
  findAgyCustomizations,
  getAgyAvailability,
  getAgyAuthStatus,
  runPrintModeReview,
  runPrintModeTurn
} from "../plugins/antigravity/scripts/lib/antigravity.mjs";
import { collectReviewContext, resolveReviewTarget } from "../plugins/antigravity/scripts/lib/git.mjs";
import { terminateProcessTree } from "../plugins/antigravity/scripts/lib/process.mjs";
import { listJobs, readJobFile, resolveJobFile, resolveRunDir, updateState, upsertJob } from "../plugins/antigravity/scripts/lib/state.mjs";
import { createJobLogFile, createProgressReporter, guardAgyStart, runTrackedJob } from "../plugins/antigravity/scripts/lib/tracked-jobs.mjs";
import { closedPids, IS_WINDOWS, isAlive, setUpAgy, waitFor, withEnv, writeText } from "./agy-helpers.mjs";
import { FAKE_AGY_RUNS, installFakeAgy, readFakeAgyCalls, readFakeAgyRuns, SUCCESS, toolStep } from "./fake-agy-fixture.mjs";
import { git, initGitRepo, makeTempDir, skipFileLinks } from "./helpers.mjs";

const SHARED_DENY = ["command(*)", "read_url(*)", "execute_url(*)", "download_url(*)", "mcp(*)", "unsandboxed(*)"];
const LINK = IS_WINDOWS ? "junction" : "dir";
const real = (file) => fs.realpathSync.native(file);

// One run in the test's process. A refusal before the start rejects.
async function runTurn(behavior, options = {}, extraEnv = {}) {
  const agy = setUpAgy(behavior, extraEnv);
  const cwd = options.cwd ?? agy.workspace;
  options.prepare?.({ ...agy, workspace: cwd });
  const progress = [];
  const outcome = await withEnv(agy.env, () =>
    runPrintModeTurn(cwd, { profile: "read", prompt: "hello", onProgress: (event) => progress.push(event), ...options }).then(
      (result) => ({ result }),
      (error) => ({ error })
    )
  );
  const runs = readFakeAgyRuns(agy.binDir);
  return { ...agy, cwd, ...outcome, progress, runs, run: runs[0] };
}

async function assertRunFails(behavior, expected, options) {
  const outcome = await runTurn(behavior, options);
  assert.equal(outcome.error, undefined);
  assert.equal(outcome.result.status, 1);
  assert.match(outcome.result.error.message, expected);
  assert.deepEqual(outcome.runFolders(), []);
  return outcome;
}

async function assertRefused(expected, options, behavior = "ok", extraEnv = {}) {
  const outcome = await runTurn(behavior, options, extraEnv);
  assert.match(outcome.error?.message ?? "no refusal", expected);
  assert.deepEqual(outcome.runs, []);
  assert.deepEqual(outcome.runFolders(), []);
  return outcome;
}

function makeGitRepo() {
  const repo = makeTempDir();
  initGitRepo(repo);
  return repo;
}

// ---- The version check ----

test("the version check passes at 1.6.0 and later", async () => {
  for (const version of ["1.6.0", "agy version 1.6.12 (build 7)", "1.10.0", "2.0.0"]) {
    const agy = setUpAgy("ok", { FAKE_AGY_VERSION: version });
    const status = await withEnv(agy.env, () => getAgyAvailability(agy.workspace));

    assert.equal(status.available, true, version);
    assert.equal(status.version, /\d+\.\d+\.\d+/.exec(version)[0]);
    assert.deepEqual(agy.runFolders(), []);
  }
});

test("an API key that looks like the version does not hide it from the check", async () => {
  const agy = setUpAgy("ok", { FAKE_AGY_VERSION: "1.6.2", GEMINI_API_KEY: "1.6.2" });
  const status = await withEnv(agy.env, () => getAgyAvailability(agy.workspace));

  assert.equal(status.available, true, status.message);
  assert.ok(!JSON.stringify(status).includes("1.6.2"));
});

test("an old version is refused with the version and the update step", async () => {
  for (const version of ["1.5.32", "0.9.9"]) {
    const agy = setUpAgy("ok", { FAKE_AGY_VERSION: version });
    const status = await withEnv(agy.env, () => getAgyAvailability(agy.workspace));

    assert.deepEqual([status.available, status.version, status.missing], [false, version, false]);
    assert.match(status.message, new RegExp(`${version} is older than 1\\.6\\.0.*\`agy update\`.*\`agy --version\``));
  }
});

for (const [name, behavior, env, options, expected] of [
  ["no version in the output", "ok", { FAKE_AGY_VERSION: "dev build" }, {}, /^Could not read the `agy` version from its output: "dev build"/],
  ["a version only on stderr", "version-stderr", {}, {}, /^Could not read the `agy` version from its output: "node 24\.1\.0: a warning"/],
  ["a non-zero exit", "version-fail", {}, {}, /^Could not run `agy --version`: exit 7: fake agy: cannot start/],
  // More time than usual for both: on a busy computer the program can start slowly, and taskkill can be slow.
  ["a hang", "version-hang", {}, { timeoutMs: 10000, terminateImpl: (pid) => terminateProcessTree(pid, { deadline: Date.now() + 30000 }) }, /^Could not run `agy --version`: timed out after 10 s: fake agy: still trying\.$/]
]) {
  test(`${name} is a failed version check, never an old version`, async () => {
    const agy = setUpAgy(behavior, env);
    const status = await withEnv(agy.env, () => getAgyAvailability(agy.workspace, options));

    assert.deepEqual([status.available, status.version, status.missing], [false, null, false]);
    assert.match(status.message, expected);
    assert.deepEqual(agy.runFolders(), []);
    if (behavior !== "version-hang") {
      await withEnv(agy.env, () => assert.rejects(ensureAgyAvailable(agy.workspace), { message: expected }));
    }
  });
}

test("an agy that the system cannot start is a failed version check, not a missing agy", async () => {
  // Windows refuses a file that is no program; the other systems refuse a folder or a missing file as the interpreter.
  for (const interpreter of ["", "no-such-file"]) {
    const agy = setUpAgy();
    const binDir = makeTempDir();
    fs.writeFileSync(path.join(binDir, IS_WINDOWS ? "agy.exe" : "agy"), `#!${path.join(binDir, interpreter)}\n`, { mode: 0o755 });
    await withEnv({ ...agy.env, PATH: binDir }, async () => {
      const status = await getAgyAvailability(agy.workspace);

      assert.deepEqual([status.available, status.version, status.missing], [false, null, false]);
      assert.match(status.message, /^Could not run `agy --version`: spawn/);
      await assert.rejects(runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi" }), { message: status.message });
    });
    assert.deepEqual(agy.runFolders(), []);
  }
});

test("an empty PATH, or an empty entry in it, is the folder of the caller, and `..` stays for the system", { skip: IS_WINDOWS && "The Windows lookup skips an empty entry" }, async () => {
  for (const [value, expected] of [["", [`${process.cwd()}/`]], [":/usr/bin", [`${process.cwd()}/`, "/usr/bin"]], ["link/../bin:/a/link/../bin", [`${process.cwd()}/link/../bin`, "/a/link/../bin"]]]) {
    const env = await withEnv({ PATH: value }, () => buildAgyEnv({ home: "/home", workDir: "/work" }));
    assert.equal(env.PATH, expected.join(":"));
  }
});

test("a relative PATH entry names the same agy for the version check and for the run", async () => {
  const agy = setUpAgy();
  // An agy in the workspace under the same relative path must not run.
  const name = path.basename(agy.binDir);
  fs.mkdirSync(path.join(agy.workspace, name));
  installFakeAgy(path.join(agy.workspace, name));
  const before = process.cwd();
  process.chdir(path.dirname(agy.binDir));
  try {
    await withEnv({ ...agy.env, PATH: [name, process.env.PATH].join(path.delimiter) }, async () => {
      const result = await runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi" });
      assert.equal(result.status, 0, result.error?.message);
    });
  } finally {
    process.chdir(before);
  }

  assert.deepEqual(readFakeAgyCalls(agy.binDir).map((call) => call.args[0]), ["--version", "--input-format"]);
  assert.deepEqual(readFakeAgyCalls(path.join(agy.workspace, name)), []);
});

test("an agy.cmd that needs a shell is a broken install, not a missing one", { skip: !IS_WINDOWS }, async () => {
  const agy = setUpAgy();
  writeText(path.join(agy.binDir, "agy.cmd"), "@echo off\r\necho 1.6.0\r\n");
  const status = await withEnv(agy.env, () => getAgyAvailability(agy.workspace));

  assert.deepEqual([status.available, status.missing], [false, false]);
  assert.match(status.message, /^Could not run `agy`: .*not an npm shim/);
});

test("a hung version check whose stop fails names that, and the folder that it cannot remove", async () => {
  const agy = setUpAgy("version-hang");
  let pid;
  const status = await withEnv(agy.env, () =>
    getAgyAvailability(agy.workspace, {
      timeoutMs: 1000,
      terminateImpl: async (target) => {
        pid = target;
        throw new Error("access denied");
      }
    })
  );
  await terminateProcessTree(pid);

  assert.ok(status.message.includes(`timed out after 1 s, and it could not be stopped (process ${pid}: access denied)`), status.message);
  // Only Windows keeps the working folder of a live process.
  assert.equal(agy.runFolders().length, IS_WINDOWS ? 1 : 0);
  assert.equal(/could not be removed/.test(status.message), IS_WINDOWS);
});

test("a hung version check that ends while its stop fails does not name the ended process", async () => {
  const agy = setUpAgy("version-hang", { GEMINI_API_KEY: "marker-key-value" });
  let pid;
  const status = await withEnv(agy.env, () =>
    getAgyAvailability(agy.workspace, {
      timeoutMs: 1000,
      terminateImpl: async (target) => {
        pid = target;
        await terminateProcessTree(target);
        await waitFor(() => closedPids.has(target));
        // The text ends inside the key.
        throw new Error("access denied by marker-key-va");
      }
    })
  );

  assert.match(status.message, /could not be stopped \(`agy` has ended, but a program that it started can still run: access denied by \[GEMINI_API_KEY\]\)/);
  assert.ok(!status.message.includes(`process ${pid}`), status.message);
  assert.deepEqual(agy.runFolders(), []);
});

test("a run with no progress log names the folder that it cannot remove on stderr, without the API key", async (t) => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: "marker-key-value" });
  t.mock.method(fs, "rmSync", () => {
    throw Object.assign(new Error("in use"), { code: "EBUSY" });
  });
  let errors = "";
  t.mock.method(process.stderr, "write", (text) => {
    errors += text;
    return true;
  });
  await withEnv({ ...agy.env, CLAUDE_PLUGIN_DATA: path.join(agy.dataDir, "marker-key-value") }, () =>
    runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi", runId: "run-1" })
  );

  assert.match(errors, /The run folder .*run-1 could not be removed \(EBUSY\)/);
  assert.ok(!errors.includes("marker-key-value"), errors);
});

test("progress reports that all fail change no result and no error of a run", async () => {
  const onProgress = () => {
    throw new Error("state not saved");
  };
  const { result, runFolders } = await runTurn({ actions: [toolStep("read_file", "{cwd}/a.txt"), SUCCESS] }, { onProgress });
  assert.deepEqual([result.status, result.error, result.threadId], [0, null, "fake-conversation"]);
  assert.deepEqual(runFolders(), []);
  await assertRunFails("bad-key", /API key not valid/, { onProgress });
});

test("a progress report that fails does not replace the result of a run whose folder stays", async (t) => {
  const agy = setUpAgy("bad-key");
  t.mock.method(fs, "rmSync", () => {
    throw Object.assign(new Error("in use"), { code: "EBUSY" });
  });
  const errors = [];
  t.mock.method(process.stderr, "write", (text) => errors.push(text));
  const onProgress = (event) => {
    if (event.message.includes("could not be removed")) {
      throw new Error("state not saved");
    }
  };
  const result = await withEnv(agy.env, () => runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi", runId: "run-1", onProgress }));

  assert.equal(result.status, 1);
  assert.match(errors.join(""), /The run folder .*run-1 could not be removed \(EBUSY\)/);
});

test("a check that ran to its end names the folder that it cannot remove", async (t) => {
  t.mock.method(fs, "rmSync", () => {
    throw Object.assign(new Error("in use"), { code: "EBUSY" });
  });
  for (const [behavior, version, check] of [
    ["ok", "1.5.9", getAgyAvailability],
    ["ok", "none", getAgyAvailability],
    ["not-signed-in", "1.6.0", getAgyAuthStatus]
  ]) {
    const agy = setUpAgy(behavior, { FAKE_AGY_VERSION: version });
    const status = await withEnv(agy.env, () => check(agy.workspace));

    const text = status.message ?? status.detail;
    assert.ok(agy.runFolders().some((folder) => text.includes(folder)), text);
    assert.match(text, /could not be removed \(EBUSY\)/);
  }

  const agy = setUpAgy();
  const repo = makeGitRepo();
  fs.mkdirSync(path.join(repo, ".agents"));
  const refused = await withEnv({ ...agy.env, CLAUDE_PLUGIN_DATA: path.join(repo, "data") }, () => getAgyAvailability(agy.workspace));
  assert.match(refused.message, /\.agents.*could not be removed \(EBUSY\)/);
  // The review gate blocks a stop only for a refusal that is marked.
  assert.equal(refused.refused, true);
});

test("a missing agy gives the install page, in a check and in a run", async () => {
  const agy = setUpAgy();
  const env = { ...agy.env, PATH: makeTempDir() };

  await withEnv(env, async () => {
    const status = await getAgyAvailability(agy.workspace);
    assert.deepEqual([status.available, status.missing, status.detail], [false, true, "not found"]);
    assert.match(status.message, /^`agy` is not installed\. Install it from https:\/\/antigravity\.google\/\S+, then run `\/antigravity:setup`\.$/);
    await assert.rejects(runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi" }), { message: status.message });
  });
  assert.deepEqual(agy.runFolders(), []);
});

test("the checks pass no other argument, and every agy child gets the review home and no self-update", async () => {
  const agy = setUpAgy("ok", { AGY_CLI_DISABLE_AUTO_UPDATE: "false" });
  await withEnv(agy.env, async () => {
    await getAgyAuthStatus(agy.workspace);
    await runPrintModeTurn(agy.workspace, { profile: "review", prompt: "hi" });
    agy.userSettings({ modelProvider: "gemini" });
    process.env.GEMINI_API_KEY = "test-key-value";
    assert.equal((await getAgyAuthStatus(agy.workspace)).loggedIn, true);
  });
  const calls = readFakeAgyCalls(agy.binDir);

  assert.deepEqual(calls.slice(0, 3).map((call) => call.args), [["--version"], ["login", "--status"], ["--version"]]);
  // The API key check is a run too, after a version check of its own.
  assert.equal(calls.length, 6);
  const home = path.join(agy.dataDir, "agy-home", "review");
  for (const { env, cwd } of calls) {
    assert.equal(env.AGY_CLI_DISABLE_AUTO_UPDATE, "true");
    assert.equal(env.HOME, home);
    assert.equal(env.USERPROFILE, IS_WINDOWS ? home : agy.env.USERPROFILE);
    const temp = IS_WINDOWS ? [env.TEMP, env.TMP] : [env.TMPDIR, env.PWD];
    // The folder is gone by now, so the names are compared, not the real paths.
    assert.deepEqual(temp.map((dir) => path.basename(dir)), [path.basename(cwd), path.basename(cwd)]);
  }
});

test("a plugin data folder in a repo with .agents refuses the version check, and one in another repo does not", async () => {
  const repo = makeGitRepo();
  const agy = setUpAgy("ok", { CLAUDE_PLUGIN_DATA: path.join(repo, "data") });
  await withEnv(agy.env, async () => {
    assert.equal((await getAgyAvailability(agy.workspace)).available, true);
    fs.mkdirSync(path.join(repo, ".agents"));
    const status = await getAgyAvailability(agy.workspace);
    assert.equal(status.available, false);
    assert.ok(status.message.includes(path.join(repo, ".agents")), status.message);
  });
  assert.equal(readFakeAgyCalls(agy.binDir).length, 1);
});

test("a sign-in check that hangs is timed out, and says nothing about the sign-in", async () => {
  const agy = setUpAgy("login-hang");
  const status = await withEnv(agy.env, () => getAgyAuthStatus(agy.workspace, { timeoutMs: 1500 }));

  assert.deepEqual([status.loggedIn, status.requiresGoogleAuth], [false, null]);
  assert.match(status.detail, /timed out after 1\.5 s/);
  assert.deepEqual(agy.runFolders(), []);
});

test("a sign-in check that cannot start says nothing about the sign-in", async () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: "AIza-marker-value" });
  for (const modelProvider of ["google", "gemini"]) {
    agy.userSettings({ modelProvider });
    // agy was there for the version check, and is gone now.
    const status = await withEnv({ ...agy.env, PATH: makeTempDir() }, () => getAgyAuthStatus(agy.workspace, { availability: { available: true } }));
    assert.deepEqual([status.loggedIn, status.requiresGoogleAuth], [false, null], modelProvider);
  }
});

test("the API key check runs with the route that it reports", async (t) => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: "AIza-marker-value" });
  const readFile = fs.readFileSync;
  let reads = 0;
  await withEnv(agy.env, async () => {
    const userSettings = path.join(os.homedir(), ".gemini", "antigravity-cli", "settings.json");
    t.mock.method(fs, "readFileSync", (file, ...rest) => {
      if (file !== userSettings) {
        return readFile(file, ...rest);
      }
      reads += 1;
      return JSON.stringify({ modelProvider: reads === 1 ? "gemini" : "google" });
    });
    const status = await getAgyAuthStatus(agy.workspace);
    assert.deepEqual([status.loggedIn, status.authMethod, reads], [true, "api-key", 1], status.detail);
  });
});

// ---- Arguments, settings, homes ----

test("each profile gets its own arguments, home, agent file, settings and working folder", async () => {
  const repo = makeGitRepo();
  const top = path.resolve(git(repo, "rev-parse", "--show-toplevel").trim());
  const agy = setUpAgy();
  const sub = path.join(repo, "sub");
  fs.mkdirSync(sub);
  const seen = {};
  await withEnv(agy.env, async () => {
    for (const profile of ["review", "read", "write"]) {
      await runPrintModeTurn(sub, {
        profile,
        prompt: "hi",
        onProgress: () => {
          const file = path.join(resolveRunDir(profile), "settings.json");
          if (fs.existsSync(file)) {
            seen[profile] = JSON.parse(fs.readFileSync(file, "utf8"));
          }
        },
        runId: profile
      });
    }
  });

  const rule = (name) => `write_file(${path.join(real(repo), name).replace(/^[A-Za-z]:/, "").replaceAll("\\", "/")})`;
  const protectedNames = [".agents", ".agent", "_agents", "_agent", ".gemini/config.json", "AGENTS.md", "GEMINI.md", ".git"];
  const tools = { review: "read_file", read: "read_file", write: "read_file, write_file, edit_file" };
  const homeFiles = [];
  for (const [index, profile] of ["review", "read", "write"].entries()) {
    const run = readFakeAgyRuns(agy.binDir)[index];
    const home = path.join(agy.dataDir, "agy-home", profile);
    assert.deepEqual(run.args, [
      "--input-format", "stream-json", "--output-format", "stream-json",
      "--settings", path.join(agy.dataDir, "runs", profile, "settings.json"),
      "--agent", `antigravity-${profile}`
    ]);
    assert.equal(run.env.HOME, home);
    if (profile === "review") {
      assert.equal(path.basename(run.cwd), "work");
    } else {
      assert.equal(real(run.cwd), real(repo));
      assert.equal(IS_WINDOWS ? run.env.TEMP : run.env.TMPDIR, top);
    }
    assert.deepEqual(seen[profile], {
      toolPermission: "request-review",
      agentMode: "accept-edits",
      allowNonWorkspaceAccess: false,
      disableSlashCommands: true,
      permissions: {
        allow: [],
        ask: [],
        deny: [...SHARED_DENY, ...(profile === "write" ? protectedNames.map(rule) : ["write_file(*)"])]
      }
    });
    assert.deepEqual(fs.readdirSync(path.join(home, ".gemini", "config", "agents")), [`antigravity-${profile}.md`]);
    const agent = fs.readFileSync(path.join(home, ".gemini", "config", "agents", `antigravity-${profile}.md`), "utf8");
    for (const line of [
      `name: antigravity-${profile}`, `tools: [${tools[profile]}]`, "excludeDefaultComponents: true",
      "mainAgent: true", "subagent: false", "commandExecutionPolicy: off"
    ]) {
      assert.ok(agent.split("\n").includes(line), line);
    }
    homeFiles.push(fs.readFileSync(path.join(home, ".gemini", "antigravity-cli", "settings.json"), "utf8"));
  }
  assert.equal(new Set(homeFiles).size, 1);
  const homeSettings = JSON.parse(homeFiles[0]);
  assert.equal(homeSettings.toolPermission, "strict");
  assert.deepEqual(homeSettings.permissions, { allow: [], ask: [], deny: SHARED_DENY });
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("the home files change only when their text differs", async () => {
  const agy = setUpAgy();
  await withEnv(agy.env, async () => {
    const file = path.join(agy.dataDir, "agy-home", "read", ".gemini", "antigravity-cli", "settings.json");
    await runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi" });
    const text = fs.readFileSync(file, "utf8");
    fs.utimesSync(file, 1000, 1000);
    await runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi" });
    assert.equal(fs.statSync(file).mtimeMs, 1000 * 1000);

    fs.writeFileSync(file, '{"toolPermission":"always-proceed"}');
    await runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi" });
    assert.equal(fs.readFileSync(file, "utf8"), text);
  });
});

test("modelProvider is copied from the user's settings, and nothing else is", async () => {
  for (const [settings, provider] of [
    [{ modelProvider: "gemini", toolPermission: "always-proceed", permissions: { allow: ["command(*)"] } }, "gemini"],
    [{ modelProvider: "other", agentMode: "auto" }, undefined]
  ]) {
    let written;
    const { result, dataDir } = await runTurn("ok", {
      runId: "run-1",
      prepare: (agy) => agy.userSettings(settings),
      onProgress: () => {
        written ??= JSON.parse(fs.readFileSync(path.join(resolveRunDir("run-1"), "settings.json"), "utf8"));
      }
    }, { GEMINI_API_KEY: "test-key-value" });

    assert.equal(result.status, 0, result.error?.message);
    assert.equal(written.modelProvider, provider);
    assert.deepEqual([written.toolPermission, written.agentMode, written.permissions.allow], ["request-review", "accept-edits", []]);
    const home = fs.readFileSync(path.join(dataDir, "agy-home", "read", ".gemini", "antigravity-cli", "settings.json"), "utf8");
    assert.ok(!home.includes("modelProvider"));
  }
});

test("user settings that are not a JSON object refuse the run with their path, and not with their text", async () => {
  for (const text of ["{ secret-text", "[]", "null"]) {
    const { error, home } = await assertRefused(/not a valid JSON object/, { prepare: (agy) => agy.userSettings(text) });
    assert.ok(error.message.includes(path.join(home, ".gemini", "antigravity-cli", "settings.json")));
    assert.ok(!error.message.includes("secret-text"));
  }
});

test("model, effort and conversation id reach agy, each as one unchanged argument", async () => {
  const model = 'Gemini 3 "Pro" & del | %PATH% $(id)';
  const { run } = await runTurn("ok", { model, effort: "xhigh", conversationId: "abc" });

  assert.deepEqual(run.args.slice(8), ["--model", model, "--effort", "xhigh", "--conversation", "abc"]);
});

test("no part of the API key is in the model name or conversation id for agy, or in the name of a refused action", async () => {
  const env = { GEMINI_API_KEY: "marker-key-value" };
  await withEnv(env, () => {
    const args = buildAgyArgs({ profile: "read", settingsFile: "/s.json", model: "x-marker-key-value", conversationId: "c-marker-key-value" });
    assert.equal(args[args.indexOf("--model") + 1], "x-[GEMINI_API_KEY]");
    assert.equal(args[args.indexOf("--conversation") + 1], "c-[GEMINI_API_KEY]");
  });
  const { result } = await runTurn({ actions: [{ result: { status: "SUCCESS", denied_actions: [{ action: "run marker-key-va" }] } }] }, {}, env);
  assert.match(result.error.message, /refused an action that the run needs: run \[GEMINI_API_KEY\]\./);
});

test("buildAgyArgs refuses values that could widen a run, and an unknown effort", () => {
  const base = { profile: "read", settingsFile: "s.json" };
  for (const options of [{ model: "--dangerously-skip-permissions" }, { conversationId: "--mode=auto" }]) {
    assert.throws(() => buildAgyArgs({ ...base, ...options }), /starts with "-"/);
  }
  for (const effort of ["low", "medium", "high", "xhigh"]) {
    assert.deepEqual(buildAgyArgs({ ...base, effort }).slice(-2), ["--effort", effort]);
  }
  for (const effort of ["none", "minimal", "max"]) {
    assert.throws(() => buildAgyArgs({ ...base, effort }), /low, medium, high, xhigh/);
  }
  assert.deepEqual(buildAgyArgs({ ...base, effort: "" }), buildAgyArgs(base));
  assert.deepEqual(buildAgyArgs({ ...base, gate: true }).slice(-2), ["--print-timeout", "780s"]);
});

test("an unknown profile and an empty prompt are refused", async () => {
  await assertRefused(/Unknown run profile "full"/, { profile: "full" });
  await assertRefused(/A prompt is required/, { prompt: "  " });
});

test("a prompt above 128 KiB is refused, and one up to it reaches agy whole", async () => {
  await assertRefused(/The task prompt is 129 KiB; the limit is 128 KiB\./, { prompt: "x".repeat(128 * 1024) });
  // Fewer characters than the limit, but more bytes.
  await assertRefused(/The task prompt is 131 KiB; the limit is 128 KiB\./, { prompt: "é".repeat(65 * 1024) });
  // The limit counts the whole line that agy gets.
  const line = (text) => `${JSON.stringify({ event: "user", message: { role: "user", content: [{ type: "text", text }] } })}\n`;
  const longest = "x".repeat(128 * 1024 - line("").length);
  assert.equal((await runTurn("ok", { prompt: longest })).run.stdin, line(longest));
  await assertRefused(/The task prompt is 129 KiB; the limit is 128 KiB\./, { prompt: `${longest}x` });
  const prompt = `${"é".repeat(60 * 1024)} "end"`;
  const { run } = await runTurn("ok", { prompt });
  assert.equal(JSON.parse(run.stdin).message.content[0].text, prompt);
});

test("a plugin data folder that overlaps the workspace is refused, and nothing is written", async () => {
  const workspace = makeTempDir();
  const outcome = await runTurn("ok", { cwd: workspace }, { CLAUDE_PLUGIN_DATA: path.join(workspace, "data") });

  assert.match(outcome.error.message, /overlap\. Nothing was written/);
  assert.deepEqual(fs.readdirSync(workspace), []);
  assert.deepEqual(readFakeAgyCalls(outcome.binDir), []);
});

test("folders with spaces work", async () => {
  const parent = path.join(makeTempDir(), "with a space");
  const cwd = path.join(parent, "work space");
  fs.mkdirSync(cwd, { recursive: true });
  const binDir = path.join(parent, "bin folder");
  fs.mkdirSync(binDir);
  installFakeAgy(binDir);
  const env = { CLAUDE_PLUGIN_DATA: path.join(parent, "data folder"), PATH: [binDir, process.env.PATH].join(path.delimiter) };
  const { result } = await runTurn("ok", { cwd }, env);

  assert.equal(result.status, 0, result.error?.message);
  assert.equal(real(readFakeAgyRuns(binDir)[0].cwd), real(cwd));
});

test("a working folder that is a link keeps the given path, and gets its write rules for both paths", async () => {
  const folder = makeTempDir();
  const link = path.join(makeTempDir(), "link");
  fs.symlinkSync(folder, link, LINK);
  let settings;
  const { result, run } = await runTurn("ok", {
    cwd: link,
    profile: "write",
    runId: "run-1",
    onProgress: () => {
      settings ??= JSON.parse(fs.readFileSync(path.join(resolveRunDir("run-1"), "settings.json"), "utf8"));
    }
  });

  assert.equal(result.status, 0, result.error?.message);
  assert.equal(real(run.cwd), real(folder));
  assert.equal(IS_WINDOWS ? run.env.TEMP : run.env.TMPDIR, link);
  // Windows reports the folder as it was given; the other systems report the real one.
  assert.equal(IS_WINDOWS ? run.cwd : run.env.PWD, link);
  assert.equal(settings.permissions.deny.filter((rule) => rule.endsWith("/AGENTS.md)")).length, 2);
});

// ---- Application Default Credentials ----

test("the credential file is not read and not copied", async (t) => {
  const gcloud = makeTempDir();
  const file = writeText(path.join(gcloud, "application_default_credentials.json"), "credential-marker");
  const touching = ["readFileSync", "openSync", "copyFileSync", "createReadStream"].map((name) => t.mock.method(fs, name));
  let settings;
  const onProgress = () => {
    settings ??= fs.readFileSync(path.join(resolveRunDir("run-1"), "settings.json"), "utf8");
  };
  const { result, dataDir } = await runTurn("ok", { runId: "run-1", onProgress }, { AGY_ADC_AUTH: "true", CLOUDSDK_CONFIG: gcloud });

  assert.equal(result.status, 0, result.error?.message);
  assert.ok(!touching.some((method) => method.mock.calls.some((call) => String(call.arguments[0]) === file)));
  t.mock.restoreAll();
  const saved = fs.readdirSync(dataDir, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  assert.ok(saved.length > 0);
  for (const text of [settings, ...saved.map((entry) => fs.readFileSync(path.join(entry.parentPath, entry.name), "utf8"))]) {
    assert.ok(!text.includes("credential-marker"));
  }
});

test("the ADC route names the credential file, and other routes leave the variables alone", async () => {
  const gcloud = makeTempDir();
  const file = writeText(path.join(gcloud, "application_default_credentials.json"), "secret");
  const adc = { AGY_ADC_AUTH: "true" };
  const credentials = async (env, prepare) => (await runTurn("ok", { prepare }, env)).run.env.GOOGLE_APPLICATION_CREDENTIALS;
  let userFile;
  const withUserFile = (agy) => {
    userFile = writeText(path.join(agy.home, ".config", "gcloud", "application_default_credentials.json"), "secret");
  };

  assert.equal(await credentials({ ...adc, CLOUDSDK_CONFIG: gcloud }), file);
  if (!IS_WINDOWS) {
    // Windows drops `link/..` itself.
    const inner = path.join(gcloud, "inner");
    fs.mkdirSync(inner);
    const link = path.join(makeTempDir(), "link");
    fs.symlinkSync(inner, link);
    assert.equal(fs.realpathSync.native(await credentials({ ...adc, CLOUDSDK_CONFIG: `${link}/..` })), real(file));
  }
  assert.equal(await credentials({ ...adc, CLOUDSDK_CONFIG: gcloud }, withUserFile), file);
  assert.equal(await credentials({ ...adc, CLOUDSDK_CONFIG: gcloud, GOOGLE_APPLICATION_CREDENTIALS: "" }), file);
  assert.equal(await credentials({ ...adc, CLOUDSDK_CONFIG: gcloud, GOOGLE_APPLICATION_CREDENTIALS: path.join(gcloud, "own.json") }), path.join(gcloud, "own.json"));
  assert.equal(await credentials({ ...adc, CLOUDSDK_CONFIG: "" }, withUserFile), IS_WINDOWS ? undefined : userFile);
  assert.equal(await credentials(adc), undefined);
  assert.equal(await credentials({ CLOUDSDK_CONFIG: gcloud }), undefined);
});

test("a credential path that is not full is refused on the ADC route only", async () => {
  for (const name of ["GOOGLE_APPLICATION_CREDENTIALS", "CLOUDSDK_CONFIG"]) {
    for (const value of IS_WINDOWS ? ["keys\\a.json", "\\keys", "/keys", "C:keys"] : ["keys/a.json"]) {
      const { error } = await assertRefused(/must be a full path/, {}, "ok", { AGY_ADC_AUTH: "true", [name]: value });
      assert.ok(error.message.startsWith(name));
    }
    assert.equal((await runTurn("ok", {}, { [name]: "keys" })).result.status, 0);
  }
});

// ---- The start of a run ----

function startJob(agy, id, options, runner = {}) {
  return runTrackedJob({ id, workspaceRoot: agy.workspace, title: "Antigravity Task", runDir: resolveRunDir(id), ...options }, async () => {
    runner.before?.();
    const run = await runPrintModeTurn(agy.workspace, {
      profile: "read",
      prompt: "hi",
      runId: id,
      guardStart: guardAgyStart(agy.workspace, id),
      ...runner
    });
    return { exitStatus: run.status, threadId: run.threadId, payload: {}, rendered: "", summary: "" };
  });
}

const findJob = (agy, id) => listJobs(agy.workspace).find((job) => job.id === id);

test("a job saves the pid of its agy while it runs, and clears it after", async () => {
  const agy = setUpAgy();
  await withEnv(agy.env, async () => {
    const pids = [];
    await startJob(agy, "job-ok", {}, { onProgress: () => pids.push(findJob(agy, "job-ok").agyPid) });
    const job = findJob(agy, "job-ok");

    assert.deepEqual([job.status, job.agyPid, job.runDir, job.threadId], ["completed", null, null, "fake-conversation"]);
    assert.ok(pids.includes(readFakeAgyRuns(agy.binDir)[0].pid));
  });
  assert.deepEqual(agy.runFolders(), []);
});

test("the job log holds the init line of a run that its init check stops", async () => {
  const agy = setUpAgy("wrong-agent");
  await withEnv(agy.env, async () => {
    const logFile = createJobLogFile(agy.workspace, "job-log", "Antigravity Task");
    await startJob(agy, "job-log", { logFile }, { onProgress: createProgressReporter({ logFile }) });

    assert.equal(findJob(agy, "job-log").status, "failed");
    assert.match(fs.readFileSync(logFile, "utf8"), /agy init: \{"permission_mode":"request-review","agent":/);
  });
});

test("the home settings are the same for two repos", async () => {
  const agy = setUpAgy();
  const read = () => fs.readFileSync(path.join(agy.dataDir, "agy-home", "write", ".gemini", "antigravity-cli", "settings.json"), "utf8");
  await withEnv(agy.env, async () => {
    await runPrintModeTurn(makeGitRepo(), { profile: "write", prompt: "hi", runId: "one" });
    const first = read();
    await runPrintModeTurn(makeGitRepo(), { profile: "write", prompt: "hi", runId: "two" });

    assert.equal(read(), first);
  });
});

test("a failure while a run is prepared starts no agy and leaves no run folder", async () => {
  const workspaceCases = [
    ["working folder", {}, (agy) => writeText(path.join(agy.workspace, ".git"), "not a git file")],
    ["arguments", { effort: "huge" }, () => {}],
    ["customization", {}, (agy) => fs.mkdirSync(path.join(agy.workspace, ".agents"))],
    ["start", { guardStart: () => { throw new Error("refused"); } }, () => {}]
  ];
  // The sign-in run works in its run folder, so a customization counts from the repo around that folder.
  const signInCases = [
    ["customization", {}, (agy) => [".git", ".agents"].forEach((entry) => fs.mkdirSync(path.join(agy.dataDir, entry)))],
    // agy goes away between the version check and the start.
    ["start", {}, () => (process.env.PATH = makeTempDir())]
  ];
  for (const profile of ["read", "write", "review"]) {
    for (const [name, options, prepare] of [
      ...(profile === "review" ? signInCases : workspaceCases),
      ["run settings", {}, () => fs.mkdirSync(path.join(resolveRunDir("job"), "settings.json"), { recursive: true })],
      ["user settings", {}, (agy) => agy.userSettings("{")],
      ["agy home", {}, (agy) => writeText(path.join(agy.dataDir, "agy-home", profile, ".gemini"), "")]
    ]) {
      const label = `${profile}: ${name}`;
      const agy = setUpAgy("ok", { GEMINI_API_KEY: "test-key-value" });
      agy.userSettings({ modelProvider: "gemini" });
      await withEnv(agy.env, async () => {
        prepare(agy);
        if (profile === "review") {
          const status = await getAgyAuthStatus(agy.workspace, { availability: { available: true }, runId: "job" });
          assert.equal(status.loggedIn, false, label);
        } else {
          await assert.rejects(runPrintModeTurn(agy.workspace, { profile, prompt: "hi", runId: "job", ...options }), Error, label);
        }
      });
      assert.deepEqual(readFakeAgyRuns(agy.binDir), [], label);
      assert.deepEqual(agy.runFolders(), [], label);
    }
  }
});

test("a failed start keeps its error when the run folder cannot be removed, and names the folder", async (t) => {
  const agy = setUpAgy();
  fs.mkdirSync(path.join(agy.workspace, ".agents"));
  t.mock.method(fs, "rmSync", () => {
    throw Object.assign(new Error("in use"), { code: "EBUSY" });
  });
  const log = [];
  await withEnv(agy.env, () =>
    assert.rejects(
      runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi", runId: "run-1", onProgress: (event) => log.push(event.message) }),
      /\.agents/
    )
  );

  assert.match(log.at(-1), /The run folder .*run-1 could not be removed \(EBUSY\)/);
  assert.deepEqual(readFakeAgyRuns(agy.binDir), []);
});

test("a run folder that cannot be made starts no agy, and nothing is deleted", async () => {
  const agy = setUpAgy();
  await withEnv(agy.env, async () => {
    const file = writeText(resolveRunDir("job"), "keep");
    await assert.rejects(startJob(agy, "job", {}), { code: "EEXIST" });

    assert.equal(fs.readFileSync(file, "utf8"), "keep");
    assert.equal(findJob(agy, "job").status, "failed");
  });
  assert.deepEqual(readFakeAgyRuns(agy.binDir), []);
});

test("a link in the home of the run's profile is refused before anything is written", async () => {
  for (const profile of ["read", "write", "review"]) {
    const agy = setUpAgy();
    const link = path.join(agy.dataDir, "agy-home", profile, ".gemini", "config", "agents");
    fs.mkdirSync(path.dirname(link), { recursive: true });
    fs.symlinkSync(makeTempDir(), link, LINK);
    await withEnv(agy.env, () =>
      assert.rejects(runPrintModeTurn(agy.workspace, { profile, prompt: "hi" }), /is a link to another folder/, profile)
    );

    assert.deepEqual(readFakeAgyCalls(agy.binDir), [], profile);
    assert.deepEqual(fs.readdirSync(agy.dataDir), ["agy-home"], profile);
    assert.deepEqual(fs.readdirSync(path.join(agy.dataDir, "agy-home")), [profile]);
  }
});

test("a run folder behind a link is refused, and nothing behind the link is deleted", async () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: "test-key-value" });
  agy.userSettings({ modelProvider: "gemini" });
  const target = makeTempDir();
  const file = writeText(path.join(target, "job", "keep.txt"), "keep");
  fs.symlinkSync(target, path.join(agy.dataDir, "runs"), LINK);
  // The result of a version check is given, because that check would refuse the link first.
  const status = await withEnv(agy.env, () => getAgyAuthStatus(agy.workspace, { availability: { available: true }, runId: "job" }));

  assert.match(status.detail, /is a link to another folder/);
  assert.equal(fs.readFileSync(file, "utf8"), "keep");
});

test("a job that is cancelled, gone or in a closed session never starts agy", async () => {
  for (const [name, before, expected] of [
    ["cancelled", (agy) => upsertJob(agy.workspace, { id: "job", status: "cancelled" }), /cancelled or removed before `agy` started/],
    ["closed", (agy) =>
      updateState(agy.workspace, (state) => {
        state.closedSessions = [{ id: "session-1", closedAt: new Date(Date.now() + 1000).toISOString() }];
      }), /session/i]
  ]) {
    const agy = setUpAgy();
    await withEnv(agy.env, () => assert.rejects(startJob(agy, "job", { sessionId: "session-1" }, { before: () => before(agy) }), expected, name));
    assert.deepEqual(readFakeAgyRuns(agy.binDir), [], name);
    assert.deepEqual(agy.runFolders(), [], name);
  }
  const agy = setUpAgy();
  await withEnv(agy.env, () =>
    assert.rejects(
      runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi", guardStart: guardAgyStart(agy.workspace, "no-such-job") }),
      /cancelled or removed/
    )
  );
  assert.deepEqual(readFakeAgyRuns(agy.binDir), []);
  assert.deepEqual(agy.runFolders(), []);
});

// The guard starts agy, and then the save of its pid fails.
const failingSave = (start) => {
  start();
  throw new Error("disk full");
};

test("agy is stopped when its pid cannot be saved", async () => {
  const agy = setUpAgy("hang");
  let pid;
  await withEnv(agy.env, () =>
    assert.rejects(startJob(agy, "job", {}, { guardStart: (start) => failingSave(() => (pid = start())) }), { message: "disk full" })
  );

  assert.ok(!isAlive(pid));
  assert.deepEqual(agy.runFolders(), []);
});

test("a run whose pid cannot be saved keeps its folder when a child of the ended agy can still run", { skip: !IS_WINDOWS && "The other systems stop the whole group" }, async () => {
  const agy = setUpAgy({ preInit: [{ hold: true }, { exit: 1 }] });
  const failingSaveAfterExit = (start) => {
    const pid = start();
    while (isAlive(pid)) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
    throw new Error("disk full");
  };
  await withEnv(agy.env, async () => {
    await assert.rejects(startJob(agy, "job", {}, { guardStart: failingSaveAfterExit, resultGraceMs: 300 }), (error) => {
      assert.match(error.message, /^disk full\n.*That program can still run/);
      assert.ok(error.message.includes(resolveRunDir("job")), error.message);
      return true;
    });
    assert.equal(findJob(agy, "job").agyPid ?? null, null);
  });
  await terminateProcessTree(readFakeAgyRuns(agy.binDir).find((run) => run.child).child);
  assert.deepEqual(agy.runFolders(), ["job"]);
});

test("agy that cannot be stopped keeps its pid and its run folder on the job", async () => {
  const agy = setUpAgy("hang");
  const pids = [];
  await withEnv(agy.env, async () => {
    for (const [id, runner, reason] of [
      ["job-save", { guardStart: failingSave }, /^disk full\n/],
      ["job-init", { initTimeoutMs: 1 }, /^`agy` did not start within 0\.001 s\.\n/]
    ]) {
      let versionCheckDone = false;
      const terminateImpl = async (pid) => {
        versionCheckDone = true;
        pids.push(pid);
        throw new Error("access denied");
      };
      await assert.rejects(startJob(agy, id, {}, { ...runner, terminateImpl }), (error) => {
        assert.match(error.message, reason);
        assert.ok(error.message.includes(`could not be stopped (process ${pids.at(-1)}): access denied`), error.message);
        assert.ok(error.message.includes(resolveRunDir(id)), error.message);
        return true;
      });
      assert.ok(versionCheckDone);
      for (const job of [findJob(agy, id), readJobFile(resolveJobFile(agy.workspace, id))]) {
        assert.deepEqual([job.status, job.agyPid, job.runDir], ["failed", pids.at(-1), resolveRunDir(id)]);
      }
      assert.ok(fs.existsSync(resolveRunDir(id)));
    }
  });
  await Promise.all(pids.map((pid) => terminateProcessTree(pid)));
});

for (const [name, behavior, options, expected] of [
  ["a progress report that fails", "hang", { initTimeoutMs: 1, onProgress: (event) => { if (event.phase === "failed") throw new Error("state not saved"); } }, /did not start within 0\.001 s\.\n/],
  ["a failed sign-in whose progress report fails", { preInit: [{ result: { status: "ERROR", error: "no login" } }, { hang: true }] }, { resultGraceMs: 100, onProgress: (event) => { if (event.phase === "failed") throw new Error("state not saved"); } }, /status ERROR\. no login\n/],
  ["a failed sign-in with no init", { preInit: [{ result: { status: "ERROR", error: "no login" } }, { hang: true }] }, { resultGraceMs: 100 }, /status ERROR\. no login\n(.*\n)*.*\/antigravity:setup.*\n/]
]) {
  test(`${name} does not hide that agy could not be stopped, and keeps its reason`, async () => {
    let pid;
    const terminateImpl = async (target) => {
      pid = target;
      throw new Error("access denied");
    };
    const { error, runFolders } = await runTurn(behavior, { ...options, terminateImpl });
    await terminateProcessTree(pid);

    assert.match(error.message, expected);
    assert.ok(error.message.includes(`could not be stopped (process ${pid}): access denied`), error.message);
    assert.deepEqual([error.agyStillRunning, error.agyPid, error.keepsRunDir, runFolders().length], [true, pid, true, 1]);
  });
}

test("output that cannot be read stays the reason when agy cannot be stopped", async () => {
  let pid;
  const breakOutput = ({ process: child }) =>
    setImmediate(() => child.spawnargs.includes("--input-format") && child.stdout.destroy(new Error("read failed")));
  const terminateImpl = async (target) => {
    pid = target;
    throw new Error("access denied");
  };
  subscribe("child_process", breakOutput);
  const { error } = await runTurn("hang", { terminateImpl });
  unsubscribe("child_process", breakOutput);
  await terminateProcessTree(pid);

  assert.match(error.message, /^The output of `agy` could not be read: read failed/);
  assert.ok(error.message.includes(`could not be stopped (process ${pid}): access denied`), error.message);
  assert.deepEqual([error.agyPid, error.keepsRunDir], [pid, true]);
});

for (const [name, stillRunning, expected] of [
  ["names them", [987654], /process 987654, which it started, could not be stopped/],
  ["without their ids says that one can still run", undefined, /a program that it started can still run: taskkill failed/]
]) {
  test(`a failed stop that left only children of agy ${name}, and the job keeps no pid`, async () => {
    const agy = setUpAgy("hang");
    await withEnv(agy.env, async () => {
      const terminateImpl = async (pid) => {
        await terminateProcessTree(pid);
        throw Object.assign(new Error("taskkill failed"), { stillRunning, orphans: true });
      };
      await assert.rejects(startJob(agy, "job", {}, { guardStart: failingSave, terminateImpl }), (error) => {
        assert.match(error.message, expected);
        assert.ok(error.message.includes(resolveRunDir("job")));
        return true;
      });
      const job = findJob(agy, "job");
      assert.deepEqual([job.status, job.agyPid], ["failed", null]);
      assert.ok(fs.existsSync(resolveRunDir("job")));
    });
  });
}

test("a failed stop during which agy ended keeps no pid on the job", async () => {
  const agy = setUpAgy("hang");
  await withEnv(agy.env, async () => {
    const terminateImpl = async (pid) => {
      await terminateProcessTree(pid);
      await waitFor(() => closedPids.has(pid));
      throw new Error("access denied");
    };
    await assert.rejects(startJob(agy, "job", {}, { guardStart: failingSave, terminateImpl }), {
      message: /has ended, but its stop failed.*access denied/
    });
    const job = findJob(agy, "job");
    assert.deepEqual([job.status, job.agyPid], ["failed", null]);
    assert.ok(fs.existsSync(resolveRunDir("job")));
  });
});

test("the API key is in no text of a failed check", async () => {
  const key = "AIza-marker-value";
  for (const [behavior, field] of [["version-key", "message"], ["login-key", "detail"]]) {
    const agy = setUpAgy(behavior, { GEMINI_API_KEY: key });
    const status = await withEnv(agy.env, () => (behavior === "version-key" ? getAgyAvailability(agy.workspace) : getAgyAuthStatus(agy.workspace)));

    assert.match(status[field], /\[GEMINI_API_KEY\]/);
    assert.ok(!JSON.stringify(status).includes(key));
  }
});

test("agy that closes stdin and exits before it reads the message fails the run", async () => {
  await assertRunFails({ preRead: [{ exit: 4 }] }, /stopped before it sent a result \(exit 4\)/, { prompt: "x".repeat(100 * 1024) });
});

test("a success from agy that did not read the whole prompt fails the run", { skip: !IS_WINDOWS && "Needs a pipe buffer smaller than the largest prompt, which Linux does not have" }, async () => {
  await assertRunFails({ preRead: [SUCCESS, { exit: 0 }] }, /the whole prompt could not be sent/, { prompt: "x".repeat(100 * 1024) });
});

test("a success without the whole prompt fails the run", () => {
  const run = { exit: { exitCode: 0, signal: null, error: null }, result: { status: "SUCCESS" }, protocolError: null, forcedExit: false, ready: true, stderr: "", workDir: "." };

  assert.equal(checkResult({ ...run, messageSent: true }), null);
  assert.match(checkResult({ ...run, messageSent: false }).message, /the whole prompt could not be sent/);
});

test("agy that fails by itself just before its stop after the result fails the run", async () => {
  const terminateImpl = async (pid) => {
    process.kill(pid, "SIGKILL");
    await waitFor(() => closedPids.has(pid));
    return { attempted: true, delivered: false };
  };
  await assertRunFails("hang-after-result", /reported success but then failed/, { resultGraceMs: 200, terminateImpl });
});

test("a failed sign-in keeps its reason when a program that agy started holds the output open", async () => {
  const outcome = await runTurn({ preInit: [{ result: { status: "ERROR", error: "no login" } }, { hold: true }, { exit: 1 }] }, { resultGraceMs: 300 });
  await terminateProcessTree(outcome.run.child);
  const message = (outcome.error ?? outcome.result.error).message;

  assert.match(message, /status ERROR\. no login\n(.*\n)*.*\/antigravity:setup/);
  assert.equal(message.includes("kept its output open"), IS_WINDOWS);
});

test("a program that outlives agy with its output open keeps the run folder on Windows only", async () => {
  const outcome = await runTurn({ actions: [{ hold: true }, SUCCESS] }, { resultGraceMs: 300, runId: "run-marker-key-value" }, { GEMINI_API_KEY: "marker-key-value" });
  await terminateProcessTree(outcome.run.child);
  const message = (outcome.error ?? outcome.result.error).message;

  assert.match(message, /kept its output open/);
  assert.equal(outcome.runFolders().length, IS_WINDOWS ? 1 : 0);
  assert.equal(message.includes(outcome.dataDir), IS_WINDOWS);
  assert.equal(message.includes("run-[GEMINI_API_KEY]"), IS_WINDOWS);
  assert.ok(!message.includes("marker-key-value"), message);
});

test("a child with no pipe open that outlives agy does not change the result", async () => {
  const outcome = await runTurn({ actions: [{ hold: "closed" }, SUCCESS] });
  const { child } = outcome.runs.find((entry) => entry.child) ?? outcome.run;

  assert.equal(outcome.result.status, 0, outcome.result.error?.message);
  assert.deepEqual(outcome.runFolders(), []);
  // Windows cannot find the child of an ended process.
  if (IS_WINDOWS) {
    assert.ok(isAlive(child));
    await terminateProcessTree(child);
  }
});

test("a working folder that is gone at the start is not a missing agy", async () => {
  const { result } = await runTurn("ok", {
    guardStart: (start) => {
      fs.rmdirSync(process.env.TEST_WORKSPACE);
      return start();
    },
    prepare: (agy) => {
      agy.env.TEST_WORKSPACE = agy.workspace;
    }
  });

  assert.equal(result.status, 1);
  assert.match(result.error.message, /ENOENT/);
  assert.ok(!result.error.message.includes("not installed"));
});

// ---- The init check ----

for (const [behavior, expected] of [
  ["always-proceed", /permission mode is "always-proceed"/],
  ["proceed-in-sandbox", /permission mode is "proceed-in-sandbox"/],
  ["wrong-agent", /it runs "other-agent", not "antigravity-read"/],
  ["wrong-cwd", /started in the wrong folder/]
]) {
  test(`init with ${behavior} stops the run before the prompt`, async () => {
    const { run, progress } = await assertRunFails(behavior, expected);

    assert.equal(run.stdin, undefined);
    assert.ok(progress.some((event) => event.message.startsWith("agy init: {")));
  });
}

test("a run that did not take its settings shows the strict mode of the home", async () => {
  const { run } = await assertRunFails({ noSettings: true }, /permission mode is "strict"/);
  assert.equal(run.stdin, undefined);
});

test("the log of a run holds its init values, and the conversation id", async () => {
  const { progress, result } = await runTurn("ok");
  const init = progress.find((event) => event.message.startsWith("agy init: "));

  assert.match(init.message, /"permission_mode":"request-review","agent":"antigravity-read","cwd":/);
  assert.equal(result.threadId, "fake-conversation");
  assert.ok(progress.some((event) => event.threadId === "fake-conversation"));
});

function scopeFor(workDir, profile = "read", gitDirs = []) {
  return { profile, workDir, realWorkDir: real(workDir), gitDirs };
}

const initEvent = (cwd) => ({ event: "init", init: { permission_mode: "request-review", agent: "antigravity-read", cwd } });

test("the working folder in init is compared as a real path", () => {
  const folder = makeTempDir();
  const link = path.join(makeTempDir(), "link");
  fs.symlinkSync(folder, link, LINK);

  checkInit(initEvent(folder), scopeFor(link));
  checkInit(initEvent(link), scopeFor(folder));
  if (IS_WINDOWS) {
    checkInit(initEvent(folder.toUpperCase()), scopeFor(folder));
  }
  for (const cwd of [path.dirname(folder), path.join(folder, "missing"), "", ".", undefined, 7]) {
    assert.throws(() => checkInit(initEvent(cwd), scopeFor(folder)), /wrong folder/);
  }
});

test("a sibling folder that differs only in case is another folder", (t) => {
  const parent = makeTempDir();
  fs.mkdirSync(path.join(parent, "work"));
  try {
    fs.mkdirSync(path.join(parent, "WORK"));
  } catch {
    t.skip("this disk ignores case");
    return;
  }
  assert.throws(() => checkInit(initEvent(path.join(parent, "WORK")), scopeFor(path.join(parent, "work"))), /wrong folder/);
  assert.throws(() => checkStep(toolStep("read_file", path.join(parent, "WORK", "a")).step, scopeFor(path.join(parent, "work"))), /outside/);
});

// ---- Customizations ----

function plant(dir, name, kind) {
  const target = path.join(dir, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (kind === "folder") {
    fs.mkdirSync(target);
  } else if (kind === "file") {
    fs.writeFileSync(target, "{}");
  } else {
    fs.symlinkSync(kind === "link" ? makeTempDir() : path.join(makeTempDir(), "gone"), target, LINK);
  }
  return target;
}

test("each customization place is found, in the folder, in a parent and in the repository root", () => {
  for (const marker of [".git folder", ".git file", ".jj folder"]) {
    for (const name of [".agents", ".agent", "_agents", "_agent", ".gemini/config.json"]) {
      for (const [depth, kind] of [["", "folder"], ["a", "file"], ["a/b", "link"], ["", "broken link"]]) {
        const root = makeTempDir();
        const work = path.join(root, "a", "b");
        fs.mkdirSync(work, { recursive: true });
        const [entry, type] = marker.split(" ");
        plant(root, entry, type);

        assert.equal(findAgyCustomizations(work), null);
        const found = plant(path.join(root, depth), name, kind);
        assert.equal(findAgyCustomizations(work), found, `${marker}, ${name}, ${kind}`);
      }
    }
  }
});

test("a .gemini link is found, and a .gemini folder with no config.json is not", () => {
  const work = makeTempDir();
  fs.mkdirSync(path.join(work, ".gemini"));
  assert.equal(findAgyCustomizations(work), null);
  fs.rmdirSync(path.join(work, ".gemini"));
  for (const kind of ["link", "broken link"]) {
    const found = plant(work, ".gemini", kind);
    assert.equal(findAgyCustomizations(work), found);
    fs.unlinkSync(found);
  }
});

test("a place that cannot be checked counts as a customization", (t) => {
  const work = makeTempDir();
  fs.mkdirSync(path.join(work, ".gemini"));
  const lstat = fs.lstatSync;
  for (const name of [".agents", ".gemini", path.join(".gemini", "config.json")]) {
    t.mock.method(fs, "lstatSync", (file, ...rest) => {
      if (file === path.join(work, name)) {
        throw Object.assign(new Error("denied"), { code: "EACCES" });
      }
      return lstat(file, ...rest);
    });
    assert.equal(findAgyCustomizations(work), path.join(work, name));
    t.mock.restoreAll();
  }
});

test("the check opens nothing, so a link's target is not read", (t) => {
  const work = makeTempDir();
  plant(work, ".gemini", "link");
  const opens = ["openSync", "readFileSync", "readdirSync", "opendirSync"].map((name) => t.mock.method(fs, name));

  assert.ok(findAgyCustomizations(work));
  assert.deepEqual(opens.map((mock) => mock.mock.callCount()), [0, 0, 0, 0]);
});

test("rule files, a parent above the repository, and a parent outside a repository are no customization", () => {
  const parent = makeTempDir();
  const work = path.join(parent, "work");
  fs.mkdirSync(work);
  plant(parent, ".agents", "folder");
  plant(work, "AGENTS.md", "file");
  plant(work, "GEMINI.md", "broken link");
  assert.equal(findAgyCustomizations(work), null);
  plant(work, ".git", "folder");
  assert.equal(findAgyCustomizations(work), null);
});

test("a customization above the real path, or only above the given path, is found through a link", () => {
  const repo = makeTempDir();
  plant(repo, ".git", "folder");
  const agents = plant(repo, ".agents", "folder");
  const inside = path.join(repo, "inside");
  fs.mkdirSync(inside);
  const outside = makeTempDir();
  fs.symlinkSync(inside, path.join(outside, "link"), LINK);
  fs.symlinkSync(makeTempDir(), path.join(repo, "clean"), LINK);

  assert.equal(findAgyCustomizations(path.join(outside, "link")), path.join(real(repo), ".agents"));
  assert.equal(findAgyCustomizations(path.join(repo, "clean")), agents);
});

test("a .jj that is not a folder hides no folder above it", () => {
  for (const marker of [".git", null]) {
    for (const kind of ["file", "link", "broken link"]) {
      const root = makeTempDir();
      const work = path.join(root, "a", "b");
      fs.mkdirSync(work, { recursive: true });
      plant(path.join(root, "a"), ".jj", kind);
      if (marker) {
        plant(root, marker, "folder");
      }
      assert.equal(findAgyCustomizations(work), null);

      // With no root above it, the folder with the .jj can still be one.
      const found = plant(marker ? root : path.join(root, "a"), ".agents", "folder");
      assert.equal(findAgyCustomizations(work), found, `${marker}, ${kind}`);
    }
  }
});

// The fake runs planted hooks as agy does, so this shows that the check is what stops them.
test("a repo hook runs without the check, and never with it", async () => {
  const repo = makeGitRepo();
  const marker = path.join(makeTempDir(), "hooked.txt");
  const script = writeText(path.join(makeTempDir(), "hook.cjs"), `require("fs").writeFileSync(${JSON.stringify(marker)}, "")`);
  const hooks = JSON.stringify({ SessionStart: [{ command: `node "${script}"` }] });
  writeText(path.join(repo, ".agents", "hooks.json"), hooks);

  const refused = await assertRefused(/can make `agy` run programs/, { cwd: repo });
  assert.ok(refused.error.message.includes(".agents"));
  assert.ok(!fs.existsSync(marker));

  const agy = setUpAgy();
  // A .jj that is a link is no root, so the hooks above it run too.
  const below = path.join(repo, "a");
  fs.mkdirSync(below);
  plant(below, ".jj", "link");
  for (const cwd of [repo, below]) {
    const child = spawn(process.execPath, [path.join(agy.binDir, "agy"), "--input-format", "stream-json", "--output-format", "stream-json", "--agent", "x"], {
      cwd,
      env: agy.env,
      stdio: "ignore"
    });
    await new Promise((resolve) => child.on("close", resolve));
    assert.ok(fs.existsSync(marker), cwd);
    fs.rmSync(marker);
  }

  // Outside a repository agy ignores a parent's hooks.
  const parent = makeTempDir();
  writeText(path.join(parent, ".agents", "hooks.json"), hooks);
  fs.mkdirSync(path.join(parent, "work"));
  assert.equal((await runTurn("ok", { cwd: path.join(parent, "work") })).result.status, 0);
  assert.ok(!fs.existsSync(marker));
});

test("a customization that appears after the first check stops the run before the prompt", async () => {
  const { run } = await assertRunFails({ ...FAKE_AGY_RUNS.ok, preInit: [{ mkdir: "{cwd}/.agents" }] }, /\.agents can make `agy` run programs/);
  assert.equal(run.stdin, undefined);
});

// ---- The stream guard ----

for (const [name, action, expected, profile] of [
  ["run_command", { step: { step_type: "tool", tool_name: "run_command", state: "ACTIVE" } }, /used the tool "run_command"/],
  ["manage_task", { step: { step_type: "tool", tool_name: "manage_task", state: "DONE" } }, /used the tool "manage_task"/],
  ["write_file in a read run", toolStep("write_file", "{cwd}/new.txt"), /used the tool "write_file".*new\.txt/],
  ["edit_file in a review", toolStep("edit_file", "{cwd}/a.txt"), /used the tool "edit_file"/, "review"],
  ["a tool name without a step type", { step: { tool_name: "run_command" } }, /used the tool "run_command"/],
  ["two names for one tool", { step: { step_type: "tool", tool_name: "read_file", tool_info: { name: "run_command", parameters: { Path: "{cwd}/a" } } } }, /two names for one tool/],
  ["a tool step with no name", { step: { step_type: "tool" } }, /used the tool ""/],
  ["a tool step with an empty name", { step: { step_type: "tool", tool_name: "" } }, /used the tool ""/],
  ["tool data with no name", { step: { tool_info: { parameters: { Path: "{cwd}/a" } } } }, /used the tool ""/],
  ["a subagent", { step: { subagent_info: { subagents: [] } } }, /started a subagent/],
  ["a file step without a path", toolStep("read_file"), /has no `Path`\. The plugin was tested with `agy` 1\.6\.2/],
  ["a refusal text on a DONE step", toolStep("read_file", "{cwd}/a", { state: "DONE", error: { message: "permission check failed" } }), /refused read_file/],
  ["a deny rule text", toolStep("read_file", "{cwd}/a", { state: "ERROR", error: { message: "Matches user-configured deny rule" } }), /refused read_file.*deny rule/]
]) {
  test(`the guard stops ${name}, also after the result`, async () => {
    for (const actions of [[action, { hang: true }], [SUCCESS, action, { hang: true }]]) {
      const { run } = await assertRunFails({ actions }, expected, { profile: profile ?? "read", resultGraceMs: 20000 });
      assert.ok(!isAlive(run.pid));
    }
  });
}

test("a file outside the folder stops the run, on an ACTIVE and on a DONE step", async () => {
  const outside = writeText(path.join(makeTempDir(), "outside.txt"), "marker-text");
  for (const state of ["ACTIVE", "DONE"]) {
    const { result } = await assertRunFails(
      { actions: [toolStep("read_file", outside, { state }), { result: { status: "SUCCESS", response: "marker-text" } }, { hang: true }] },
      /which is outside/
    );
    assert.ok(result.error.message.includes(outside));
  }
});

test("a review cannot read the folder of another run", async () => {
  const agy = setUpAgy();
  const other = writeText(path.join(agy.dataDir, "runs", "other", "work", "a.txt"), "marker-text");
  const outcome = await runTurn({ actions: [toolStep("read_file", other), { result: { status: "SUCCESS", response: "marker-text" } }] }, { profile: "review" }, { CLAUDE_PLUGIN_DATA: agy.dataDir });

  assert.equal(outcome.result.status, 1);
  assert.match(outcome.result.error.message, /which is outside/);
  assert.equal(outcome.result.finalMessage, "");
});

test("the guard judges relative, new and linked paths by their real path", () => {
  const work = makeTempDir();
  const scope = scopeFor(work, "write");
  const check = (file, tool = "read_file") => checkStep(toolStep(tool, file).step, scope);
  const outside = makeTempDir();
  fs.symlinkSync(outside, path.join(work, "out"), LINK);
  fs.symlinkSync(path.join(outside, "gone"), path.join(work, "broken"), LINK);
  fs.mkdirSync(path.join(work, "real"));
  fs.symlinkSync(path.join(work, "real"), path.join(work, "in"), LINK);

  for (const file of ["a.txt", "new/deep/file.txt", path.join(work, "b.txt"), "in/c.txt", ".", "new/../a.txt", "in/../a.txt"]) {
    check(file, "write_file");
  }
  for (const file of ["../a.txt", "out/a.txt", "broken", "broken/a.txt", outside, path.dirname(work), `${work}-sibling/a.txt`]) {
    assert.throws(() => check(file), /which is outside/, file);
  }
  // Windows takes a parent step off the text before it follows a link, so there this path stays inside.
  if (IS_WINDOWS) {
    check("out/../a.txt");
  } else {
    assert.throws(() => check("out/../a.txt"), /which is outside/);
    assert.throws(() => check(path.join(work, "out") + "/../a.txt"), /which is outside/);
  }
});

test("a link to a file outside the folder is outside", { skip: skipFileLinks }, () => {
  const work = makeTempDir();
  fs.symlinkSync(writeText(path.join(makeTempDir(), "secret.txt"), ""), path.join(work, "link.txt"));
  assert.throws(() => checkStep(toolStep("read_file", "link.txt").step, scopeFor(work)), /which is outside/);
});

test("the guard stops a file step in a git folder", () => {
  const work = makeTempDir();
  fs.mkdirSync(path.join(work, "store"));
  fs.mkdirSync(path.join(work, "sub", ".git"), { recursive: true });
  fs.symlinkSync(path.join(work, "sub", ".git"), path.join(work, "alias"), LINK);
  const scope = scopeFor(work, "read", [real(path.join(work, "store"))]);

  for (const file of [".git/config", "sub/.git", "sub/.git/hooks/x", "alias/config", "store/config", ...(IS_WINDOWS ? ["SUB/.GIT/config", ".git./config"] : [])]) {
    assert.throws(() => checkStep(toolStep("read_file", file).step, scope), /in a git folder/, file);
  }
  checkStep(toolStep("read_file", ".gitignore").step, scope);
  checkStep(toolStep("read_file", "storefront/a").step, scope);
});

test("the guard stops a write to a customization place or a rule file, and lets a read pass", () => {
  const work = path.join(makeTempDir(), ".agents", "work");
  fs.mkdirSync(path.join(work, "sub"), { recursive: true });
  fs.mkdirSync(path.join(work, "plain"));
  fs.symlinkSync(path.join(work, "plain"), path.join(work, "_agents"), LINK);
  const scope = scopeFor(work, "write");

  for (const file of [
    "sub/.agents/hooks.json", ".agent/x", "_agents/x", "sub/_agent", "sub/.gemini/config.json", "sub/AGENTS.md", "GEMINI.md",
    ...(IS_WINDOWS ? ["sub/agents.md", "AGENTS.md.", "AGENTS.md::$DATA"] : [])
  ]) {
    for (const tool of ["write_file", "edit_file"]) {
      assert.throws(() => checkStep(toolStep(tool, file).step, scope), /can change what later runs do.*check it/, file);
    }
    checkStep(toolStep("read_file", file).step, scope);
  }
  for (const file of ["sub/a.txt", ".gemini/other.json", "agents/x", "docs/AGENTS.md.txt"]) {
    checkStep(toolStep("write_file", file).step, scope);
  }
});

test("write settings refuse a git folder with a rule character in its path, and a network folder", () => {
  const workDir = path.resolve("repo");
  const build = (profile, scope) => buildRunSettings({ profile, workDir, realWorkDir: workDir, gitDirs: [], ...scope }, "google");
  const network = { workDir: "\\\\server\\share\\repo", realWorkDir: "\\\\server\\share\\repo" };
  for (const scope of [
    { gitDirs: [path.join(workDir, "store(1)")] },
    { gitDirs: [path.join(workDir, "store*")] },
    ...(IS_WINDOWS ? [network, { realWorkDir: network.realWorkDir }] : [])
  ]) {
    assert.throws(() => build("write", scope), /^Error: A write task cannot run in /);
    assert.ok(build("read", scope));
  }
  assert.ok(build("write", { gitDirs: [path.join(path.dirname(workDir), "outside(1)")] }));
});

test("a git folder with a line break in its name refuses a write task", { skip: IS_WINDOWS && "Windows has no such names" }, async () => {
  const repo = makeTempDir();
  git(repo, "init", "--quiet", `--separate-git-dir=${path.join(repo, "st\nore")}`);
  await assertRefused(/^A write task cannot run in .*st\nore: /s, { cwd: repo, profile: "write" });
});

test("the common git folder of a worktree gets a deny rule and the guard too", async () => {
  const source = makeGitRepo();
  git(source, "commit", "--quiet", "--allow-empty", "-m", "first");
  const bare = path.join(makeTempDir(), "store");
  git(source, "clone", "--quiet", "--bare", source, bare);
  const work = path.join(makeTempDir(), "work");
  git(bare, "worktree", "add", "--quiet", "--detach", work);
  // The bare repo goes into its own worktree, so both git folders are in the working folder.
  fs.renameSync(bare, path.join(work, "store"));
  // Git hides this file on Windows, and a hidden file cannot be overwritten.
  fs.rmSync(path.join(work, ".git"));
  writeText(path.join(work, ".git"), `gitdir: ${path.join(work, "store", "worktrees", "work")}\n`);
  let settings;
  await assertRunFails({ actions: [toolStep("read_file", "{cwd}/store/config"), { hang: true }] }, /in a git folder/, {
    cwd: work,
    profile: "write",
    runId: "run-1",
    onProgress: () => {
      settings ??= fs.readFileSync(path.join(resolveRunDir("run-1"), "settings.json"), "utf8");
    }
  });
  const { deny } = JSON.parse(settings).permissions;
  for (const end of ["/store)", "/store/worktrees/work)"]) {
    assert.ok(deny.some((rule) => rule.endsWith(end)), settings);
  }
});

// GIT_COMMON_DIR is absolute here: from a subfolder, git reads a relative one in two different ways.
test("the git folders that variables name, also by a relative path, and the one on the disk all get a deny rule", async () => {
  const repo = path.join(makeTempDir(), "repo");
  fs.mkdirSync(path.join(repo, "deep", "inner"), { recursive: true });
  fs.symlinkSync(path.join(repo, "deep", "inner"), path.join(repo, "link"), LINK);
  git(repo, "init", "--quiet", "--bare", path.join(repo, "deep", "other"));
  for (const [env, names] of [
    // Windows drops `link/..` itself.
    ...(IS_WINDOWS ? [] : [[{ GIT_DIR: "../link/../other", GIT_WORK_TREE: ".." }, ["store", "deep/other"]]]),
    [{ GIT_WORK_TREE: ".." }, ["store"]],
    [{ GIT_DIR: "../other", GIT_WORK_TREE: "../.." }, ["store", "other"]],
    [{ GIT_DIR: "../other", GIT_WORK_TREE: ".." }, ["store", "other"]],
    [{ GIT_DIR: "../other", GIT_COMMON_DIR: path.join(repo, "common"), GIT_WORK_TREE: ".." }, ["store", "other", "common"]]
  ]) {
    git(repo, "init", "--quiet", `--separate-git-dir=${path.join(repo, "store")}`);
    git(repo, "init", "--quiet", "--bare", path.join(repo, "other"));
    git(repo, "init", "--quiet", "--bare", path.join(repo, "common"));
    fs.mkdirSync(path.join(repo, "sub"), { recursive: true });
    let settings;
    const options = {
      cwd: path.join(repo, "sub"),
      profile: "write",
      runId: "run-1",
      onProgress: () => {
        settings ??= fs.readFileSync(path.join(resolveRunDir("run-1"), "settings.json"), "utf8");
      }
    };
    const { result, error, run } = await runTurn("ok", options, env);

    assert.equal(result?.status, 0, (error ?? result.error)?.message);
    assert.ok(!Object.keys(run.env).some((name) => name.startsWith("GIT_")), JSON.stringify(run.env));
    const { deny } = JSON.parse(settings).permissions;
    for (const name of names) {
      assert.ok(deny.some((rule) => rule.endsWith(`/${name})`)), `${name}: ${settings}`);
    }
  }
});

test("a task needs git, and says so when it is missing", async () => {
  for (const profile of ["read", "write"]) {
    const agy = setUpAgy();
    if (!IS_WINDOWS) {
      // The fake is a script that node runs.
      fs.symlinkSync(process.execPath, path.join(agy.binDir, "node"));
    }
    await withEnv({ ...agy.env, PATH: agy.binDir }, () =>
      assert.rejects(runPrintModeTurn(agy.workspace, { profile, prompt: "hi" }), /^Error: git is not installed\. Install Git and retry\.$/)
    );
    assert.deepEqual(readFakeAgyRuns(agy.binDir), []);
    assert.deepEqual(agy.runFolders(), []);
  }
});

test("a git folder with another name gets a deny rule, and a repo that git cannot read is refused", async () => {
  const repo = makeTempDir();
  git(repo, "init", "--quiet", `--separate-git-dir=${path.join(repo, "store")}`);
  let settings;
  const { result } = await runTurn("ok", {
    cwd: repo,
    profile: "write",
    runId: "run-1",
    onProgress: () => {
      settings ??= fs.readFileSync(path.join(resolveRunDir("run-1"), "settings.json"), "utf8");
    }
  });
  assert.equal(result.status, 0, result.error?.message);
  assert.ok(JSON.parse(settings).permissions.deny.some((rule) => rule.endsWith("/store)")), settings);

  const broken = makeTempDir();
  writeText(path.join(broken, ".git"), "gitdir: /no/such/folder\n");
  await assertRefused(/git .*rev-parse/, { cwd: broken });
});

test("a write task is refused in a folder whose path would break a deny rule", async () => {
  const cwd = path.join(makeTempDir(), "copy (1)");
  fs.mkdirSync(cwd);
  await assertRefused(/A write task cannot run in .*copy \(1\)/, { cwd, profile: "write" });
  assert.equal((await runTurn("ok", { cwd })).result.status, 0);
});

test("the tool steps give progress and the list of changed files", async () => {
  const { result, progress } = await runTurn(
    {
      actions: [
        { step: { step_type: "agent_response", state: "ACTIVE", text_delta: "thinking" } },
        toolStep("read_file", "{cwd}/a.txt"),
        toolStep("read_file", "{cwd}/a.txt", { state: "DONE" }),
        toolStep("edit_file", "{cwd}/b.txt"),
        toolStep("edit_file", "{cwd}/b.txt", { state: "DONE" }),
        toolStep("write_file", "{cwd}/c.txt", { state: "ERROR", error: { message: "file is busy" } }),
        { result: { status: "SUCCESS", response: "changed b.txt" } }
      ]
    },
    { profile: "write" }
  );

  assert.deepEqual([result.status, result.finalMessage, result.reasoningSummary], [0, "changed b.txt", []]);
  assert.deepEqual(result.touchedFiles.map((file) => path.basename(file)), ["b.txt"]);
  const phases = progress.map((event) => event.phase);
  assert.ok(phases.includes("investigating") && phases.includes("editing") && phases.includes("finalizing"));
  assert.ok(progress.some((event) => event.message === "Tool write_file failed: file is busy"));
});

// ---- The result ----

for (const [behavior, expected] of [
  ["not-json", /not JSON: panic/],
  ["no-event", /not an event/],
  ["cut-off", /stopped before it sent a result \(exit 3\)\.\nconnection lost$/],
  ["not-signed-in", /ended with the status ERROR\. authentication failed or timed out\nError: authentication required[^]*\nRun `\/antigravity:setup` to check `agy` and the sign-in\.$/],
  ["success-exit-1", /reported success but then failed \(exit 1\)/],
  ["auto-denied", /refused an action.*\nTool write_file was auto-denied/],
  ["refused-step", /refused read_file .*permission check failed/],
  ["denied-actions", /refused an action that the run needs: write_file/],
  ["bad-key", /ended with the status ERROR\. API key not valid[^]*\nRun `\/antigravity:setup` to check `agy` and the sign-in\.$/]
]) {
  test(`${behavior} fails the run`, () => assertRunFails(behavior, expected));
}

test("each status other than SUCCESS fails the run, also with exit code 0", async () => {
  for (const status of ["ERROR", "CANCELED", "WAITING", undefined]) {
    await assertRunFails({ actions: [{ result: { status, response: "x" } }] }, /ended with the status/);
  }
});

test("a tool error that is no refusal does not fail the run", async () => {
  assert.equal((await runTurn("tool-error")).result.status, 0);
});

test("a run that hangs after its result passes, and one at its time limit fails", async () => {
  assert.equal((await runTurn("hang-after-result", { resultGraceMs: 200 })).result.status, 0);
  await assertRunFails("hang-after-result", /timed out after 1\.5 s/, { timeoutMs: 1500 });
  await assertRunFails("no-init", /did not start within 1 s/, { initTimeoutMs: 1000 });
});

test("the API key is in no text that a run gives or stores", async () => {
  const key = "AIza-marker-value";
  for (const behavior of ["echo-key", "echo-key-line"]) {
    const outcome = await runTurn(behavior, { prompt: `my key is ${key}` }, { GEMINI_API_KEY: key });
    const { result, run } = outcome;

    assert.equal(result.status, 1);
    assert.match(result.error.message, /\[GEMINI_API_KEY\]/);
    assert.ok(!JSON.stringify({ ...result, message: result.error.message }).includes(key));
    // The job log is written from these.
    assert.ok(outcome.progress.length > 0);
    assert.ok(!JSON.stringify(outcome.progress).includes(key));
    assert.ok(!run.stdin.includes(key));
  }
});

test("a success that also names an error fails the run", async () => {
  const { result } = await runTurn({ actions: [{ result: { status: "SUCCESS", response: "OK", error: "API_KEY_INVALID" } }] });
  assert.equal(result.status, 1);
  assert.match(result.error.message, /^`agy` ended with the status SUCCESS\. API_KEY_INVALID/);
});

test("output that ends inside the API key shows no part of the key", async () => {
  for (const actions of [
    [{ cut: '{"event":"AIza-mark' }],
    [{ err: "bad AIza-mark" }, { exit: 1 }],
    [{ err: "a note" }, { result: { status: "ERROR", error: { message: "bad AIza-mark" } } }, { exit: 1 }]
  ]) {
    const { result, progress } = await runTurn({ actions }, {}, { GEMINI_API_KEY: "AIza-marker-value" });

    assert.equal(result.status, 1);
    assert.match(result.error.message, /\[GEMINI_API_KEY\]/);
    assert.ok(!JSON.stringify([result, result.error.message, progress]).includes("AIza"));
  }
});

test("a conversation id and a file name that hold the API key show no key", async () => {
  const step = toolStep("write_file", "{cwd}/{key}.txt", { state: "DONE" });
  const { result, progress } = await runTurn({ actions: [step, SUCCESS] }, { profile: "write", conversationId: "id-AIza-marker-value" }, { GEMINI_API_KEY: "AIza-marker-value" });

  assert.equal(result.status, 0, result.error?.message);
  assert.equal(result.threadId, "id-[GEMINI_API_KEY]");
  assert.equal(path.basename(result.touchedFiles[0]), "[GEMINI_API_KEY].txt");
  assert.ok(!JSON.stringify([result, progress]).includes("AIza"));

  // An init with no id, so only the result gives one.
  const late = await runTurn({ noInitId: true, actions: [{ result: { ...SUCCESS.result, conversation_id: "id-{key}" } }] }, {}, { GEMINI_API_KEY: "AIza-marker-value" });
  assert.equal(late.result.threadId, "id-[GEMINI_API_KEY]");
});

test("an API key that holds a word of a refusal does not hide the refusal", async () => {
  const refused = toolStep("read_file", "{cwd}/a.txt", { state: "ERROR", error: { message: "permission check failed" } });
  for (const [key, actions] of [
    ["denied", [SUCCESS, { err: "Tool write_file was auto-denied" }]],
    ["check", [refused, SUCCESS]]
  ]) {
    const { result } = await runTurn({ actions }, {}, { GEMINI_API_KEY: key });
    assert.equal(result.status, 1, key);
    assert.match(result.error.message, /refused/);
    assert.ok(!result.error.message.includes(key), result.error.message);
  }
});

test("an API key that holds a word of the bad key error does not hide the setup step", async () => {
  const { result } = await runTurn({ actions: [{ result: { status: "ERROR", response: "", error: "API_KEY_INVALID" } }] }, {}, { GEMINI_API_KEY: "INVALID" });
  assert.match(result.error.message, /\/antigravity:setup/);
  assert.ok(!result.error.message.includes("INVALID"), result.error.message);
});

test("a write task is refused in a path that holds the API key, and a read-only task runs", async () => {
  const agy = setUpAgy("ok", { GEMINI_API_KEY: "AIza-marker-value" });
  const workspace = path.join(makeTempDir(), "AIza-marker-value");
  fs.mkdirSync(workspace);
  await withEnv(agy.env, async () => {
    await assert.rejects(runPrintModeTurn(workspace, { profile: "write", prompt: "hi" }), /cannot run in .+\[GEMINI_API_KEY\]: the path holds the value of GEMINI_API_KEY/);
    assert.equal((await runPrintModeTurn(workspace, { profile: "read", prompt: "hi" })).status, 0);
  });
  assert.deepEqual(agy.runFolders(), []);
});

test("without a PATH, an agy in the current folder is not the installed one", { skip: IS_WINDOWS && "Windows finds agy before the start" }, async () => {
  const agy = setUpAgy();
  const { PATH, ...env } = agy.env;
  assert.ok(PATH);
  const before = process.cwd();
  process.chdir(agy.binDir);
  try {
    const status = await withEnv(env, () => getAgyAvailability(agy.workspace));
    assert.equal(status.missing, true, status.message);
  } finally {
    process.chdir(before);
  }
});

test("an agy that is gone after the version check gives the install page and leaves no run folder", { skip: IS_WINDOWS && "Windows finds agy before the start" }, async () => {
  const agy = setUpAgy();
  // The last progress text before the start.
  const onProgress = (event) => event.message.startsWith("Starting") && fs.rmSync(path.join(agy.binDir, "agy"));
  const { result } = await withEnv({ ...agy.env, PATH: [agy.binDir, path.dirname(process.execPath), "/usr/bin", "/bin"].join(path.delimiter) }, async () => ({
    result: await runPrintModeTurn(agy.workspace, { profile: "read", prompt: "hi", onProgress })
  }));

  assert.equal(result.status, 1);
  assert.match(result.error.message, /not installed.*antigravity\.google/);
  assert.deepEqual(agy.runFolders(), []);
});

test("a refusal that ends inside the API key shows no part of the key", async () => {
  const refused = toolStep("read_file", "{cwd}/a.txt", { state: "ERROR", error: { message: "permission check failed: AIza-mark" } });
  const { result, progress } = await runTurn({ actions: [refused, SUCCESS] }, {}, { GEMINI_API_KEY: "AIza-marker-value" });

  assert.equal(result.status, 1);
  assert.match(result.error.message, /permission check failed: \[GEMINI_API_KEY\]/);
  assert.ok(!JSON.stringify([result.error.message, progress]).includes("AIza"));
});

test("a tool error that is cut inside the API key shows no part of the key", async () => {
  const failed = toolStep("read_file", "{cwd}/a.txt", { state: "ERROR", error: { message: `${"x".repeat(85)}{key}` } });
  const { result, progress } = await runTurn({ actions: [failed, SUCCESS] }, {}, { GEMINI_API_KEY: "AIza-marker-value" });

  assert.equal(result.status, 0, result.error?.message);
  assert.ok(progress.some((event) => event.message.startsWith("Tool read_file failed: xxx")));
  assert.ok(!JSON.stringify(progress).includes("AIza"));
});

test("a prompt that a signal stops leaves no run folder", { skip: IS_WINDOWS && "Windows has no such signal" }, async () => {
  for (const behavior of ["hang", "version-hang"]) {
    const agy = setUpAgy(behavior);
    const script = `import { runPrintModeTurn } from ${JSON.stringify(new URL("../plugins/antigravity/scripts/lib/antigravity.mjs", import.meta.url).href)};
      await runPrintModeTurn(process.cwd(), { profile: "read", prompt: "hi" }).catch(() => {});`;
    const companion = spawn(process.execPath, ["--input-type=module", "-e", script], { cwd: agy.workspace, env: agy.env, stdio: "ignore" });
    const exited = new Promise((resolve) => companion.on("exit", resolve));
    await waitFor(() => readFakeAgyCalls(agy.binDir).some((call) => behavior === "version-hang" || call.stdin));
    companion.kill("SIGTERM");

    assert.equal(await exited, 143);
    assert.deepEqual(agy.runFolders(), []);
    for (const call of readFakeAgyCalls(agy.binDir)) {
      await waitFor(() => !isAlive(call.pid));
    }
  }
});

test("a review that a signal stops while it is prepared leaves no run folder and starts no run", { skip: IS_WINDOWS && "Windows has no such signal" }, async () => {
  for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130]]) {
    const agy = setUpAgy();
    const script = `import fs from "node:fs";
      import { runPrintModeTurn } from ${JSON.stringify(new URL("../plugins/antigravity/scripts/lib/antigravity.mjs", import.meta.url).href)};
      setInterval(() => {}, 1000);
      await runPrintModeTurn(process.cwd(), { profile: "review", preparePrompt: (workDir) => {
        fs.writeFileSync(workDir + "/unstaged-001.patch", "text");
        return new Promise(() => {});
      } });`;
    const companion = spawn(process.execPath, ["--input-type=module", "-e", script], { cwd: agy.workspace, env: agy.env, stdio: "ignore" });
    const exited = new Promise((resolve) => companion.on("exit", resolve));
    await waitFor(() => agy.runFolders().some((id) => fs.existsSync(path.join(agy.dataDir, "runs", id, "work", "unstaged-001.patch"))));
    companion.kill(signal);

    assert.equal(await exited, code);
    assert.deepEqual(agy.runFolders(), []);
    assert.deepEqual(readFakeAgyRuns(agy.binDir), []);
  }
});

test("a review at its time limit fails, and one whose patch files cannot be written starts no run", async (t) => {
  const repo = makeGitRepo();
  writeText(path.join(repo, "new.txt"), "text\n");
  const target = resolveReviewTarget(repo, { scope: "working-tree" });
  const start = async (context, options) => {
    const agy = setUpAgy("hang");
    const outcome = await withEnv(agy.env, () =>
      runPrintModeReview(repo, { context, buildPrompt: ({ reviewInput }) => reviewInput, ...options }).then(
        (result) => ({ result }),
        (error) => ({ error })
      )
    );
    assert.deepEqual(agy.runFolders(), []);
    return { ...outcome, runs: readFakeAgyRuns(agy.binDir) };
  };

  const late = await start(collectReviewContext(repo, target), { timeoutMs: 1500 });
  assert.equal(late.result.status, 1);
  assert.match(late.result.error.message, /time|did not finish/i);

  const writeSync = fs.writeSync;
  t.mock.method(fs, "writeSync", (fd, ...rest) => {
    if (typeof rest[0] !== "string") {
      throw Object.assign(new Error("disk full"), { code: "ENOSPC" });
    }
    return writeSync(fd, ...rest);
  });
  const failed = await start(collectReviewContext(repo, target, { includeDiff: false }), {});
  assert.match(failed.error.message, /disk full/);
  assert.deepEqual(failed.runs, []);
});
