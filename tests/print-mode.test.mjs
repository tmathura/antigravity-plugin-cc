// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: not in upstream; from
// tests/prompt-mode.test.mjs; tests the print-mode transport against the fake agy CLI.
import path from "node:path";
import process from "node:process";
import { spawn, spawnSync } from "node:child_process";
import { subscribe, unsubscribe } from "node:diagnostics_channel";
import test from "node:test";
import assert from "node:assert/strict";

import { AgyPrintModeClient, describeFailedStop, runShortCommand } from "../plugins/antigravity/scripts/lib/print-mode.mjs";
import { terminateProcessTree } from "../plugins/antigravity/scripts/lib/process.mjs";
import { closedPids, IS_WINDOWS, isAlive, waitFor, withEnv, writeText } from "./agy-helpers.mjs";
import { buildEnv, installFakeAgy, readFakeAgyCalls, readFakeAgyRuns, SUCCESS, toolStep } from "./fake-agy-fixture.mjs";
import { makeTempDir } from "./helpers.mjs";

const PRINT_MODE = new URL("../plugins/antigravity/scripts/lib/print-mode.mjs", import.meta.url).href;
const MESSAGE = '{"event":"user"}\n';

// The transport knows no profile, so the test gives the fake the home and the arguments that it needs.
function launch(behavior, options = {}) {
  const binDir = makeTempDir();
  const home = makeTempDir();
  const cwd = makeTempDir();
  const { scriptPath } = installFakeAgy(binDir, behavior);
  writeText(path.join(home, ".gemini", "config", "agents", "test-agent.md"), "");
  const inits = [];
  const events = [];
  const client = AgyPrintModeClient.start(cwd, {
    command: process.execPath,
    args: [scriptPath, "--input-format", "stream-json", "--output-format", "stream-json", "--agent", "test-agent"],
    env: buildEnv(binDir, { HOME: home, USERPROFILE: home }),
    message: MESSAGE,
    onInit: (event) => inits.push(event),
    onEvent: (event) => events.push(event),
    ...options
  });
  return { client, binDir, cwd, inits, events, stdin: () => readFakeAgyRuns(binDir)[0]?.stdin };
}

test("a run gives its events in order, its exit code and its stderr", async () => {
  const run = launch({ actions: [{ err: "a note" }, toolStep("read_file", "a.txt"), SUCCESS] });
  const exit = await run.client.exitPromise;

  assert.deepEqual([exit.exitCode, exit.error, run.client.protocolError], [0, null, null]);
  assert.equal(run.inits.length, 1);
  assert.deepEqual(run.events.map((event) => event.event), ["step_update", "result"]);
  assert.equal(run.client.result.status, "SUCCESS");
  assert.equal(run.client.stderr.trim(), "a note");
});

test("the message reaches agy unchanged, also when it is long", async () => {
  for (const text of ['say "hi" & del | %PATH% $(id) `id` é 世界 \u2028', "x".repeat(120 * 1024)]) {
    const message = `${JSON.stringify({ event: "user", text })}\n`;
    const run = launch({ actions: [SUCCESS] }, { message });
    await run.client.exitPromise;

    assert.equal(run.stdin(), message);
  }
});

test("the message is not sent when the init check fails", async () => {
  const run = launch("ok", {
    onInit: () => {
      throw new Error("wrong init");
    }
  });
  await run.client.exitPromise;

  assert.equal(run.client.protocolError.message, "wrong init");
  assert.equal(run.stdin(), undefined);
  assert.deepEqual(run.events, []);
});

test("the message is not sent when init comes while agy is being stopped", async () => {
  const run = launch("hang", {
    terminateImpl: async (pid) => {
      await initSeen;
      await terminateProcessTree(pid);
    }
  });
  let output = "";
  const initSeen = new Promise((resolve) => {
    run.client.proc.stdout.on("data", (chunk) => {
      output += chunk;
      if (/"event":"init".*\n/.test(output)) {
        resolve();
      }
    });
  });
  await run.client.close();

  assert.deepEqual([run.inits, run.stdin(), run.client.messageSent], [[], undefined, false]);
});

test("agy that closes stdin and exits before it reads the message does not crash the run", async () => {
  const run = launch({ preRead: [{ exit: 4 }] }, { message: "x".repeat(1024 * 1024) });
  const exit = await run.client.exitPromise;

  assert.equal(exit.exitCode, 4);
  assert.equal(run.client.result, null);
});

test("a message that could not be written in full is not sent, also when agy reports success", async () => {
  const unread = launch({ preRead: [SUCCESS, { exit: 0 }] }, { message: "x".repeat(1024 * 1024) });
  const exit = await unread.client.exitPromise;
  assert.deepEqual([exit.exitCode, unread.client.result.status, unread.client.messageSent], [0, "SUCCESS", false]);

  const read = launch("ok");
  await read.client.exitPromise;
  assert.equal(read.client.messageSent, true);
});

test("an event with raw line separators in its text is one event, and a blank line is none", async () => {
  const run = launch({ actions: [{ out: "" }, { result: { status: "SUCCESS", response: "a\u2028b\u2029c" } }, { out: "  " }] });
  await run.client.exitPromise;

  assert.equal(run.client.protocolError, null);
  assert.equal(run.client.result.response, "a\u2028b\u2029c");
});

for (const [name, script, expected] of [
  ["a line that is not JSON", { actions: [{ out: "panic: oops" }, { hang: true }] }, /not JSON: panic: oops/],
  ["an empty object", { actions: [{ out: "{}" }, { hang: true }] }, /not an event: \{\}/],
  ["an array", { actions: [{ out: "[]" }, { hang: true }] }, /not an event: \[\]/],
  ["a string", { actions: [{ out: '"str"' }, { hang: true }] }, /not an event: "str"/],
  ["an unknown event", { actions: [{ event: { event: "tool_call", tool_call: {} } }, { hang: true }] }, /unknown type: .*tool_call/],
  ["an unknown event after the result", { actions: [SUCCESS, { event: { event: "later" } }, { hang: true }] }, /unknown type: .*later/],
  ["a step without its data", { actions: [{ event: { event: "step_update" } }, { hang: true }] }, /without its data: .*step_update/],
  ["a step whose data is an array, before a success", { actions: [{ event: { event: "step_update", step_update: [] } }, SUCCESS] }, /without its data: .*step_update/],
  ["a result that is not an object", { actions: [{ event: { event: "result", result: "ok" } }, { hang: true }] }, /without its data: .*result/],
  ["a result without its data", { actions: [{ event: { event: "result" } }, { hang: true }] }, /without its data: .*result/],
  ["a result whose data is an array", { actions: [{ event: { event: "result", result: [] } }, { hang: true }] }, /without its data: .*result/],
  ["an event that is cut off after the result", { actions: [SUCCESS, { cut: '{"event":"step_update","step' }] }, /not JSON: .*step_update/],
  ["a second init", { actions: [{ event: { event: "init", init: {} } }, { hang: true }] }, /second init/],
  ["a second result", { actions: [SUCCESS, SUCCESS, { hang: true }] }, /second result/]
]) {
  test(`${name} stops the run`, async () => {
    const run = launch(script);
    const exit = await run.client.exitPromise;

    assert.match(run.client.protocolError.message, expected);
    assert.ok(!isAlive(run.client.proc.pid), `still alive; ${exit.error?.message ?? "the stop reported no error"}`);
  });
}

for (const [name, event, expected, then = [{ hang: true }]] of [
  ["an init without its data", { event: "init", init: null }, /without its data/],
  ["an init whose data is an array", { event: "init", init: [] }, /without its data/],
  ["a step before init", { event: "step_update", step_update: {} }, /step_update event before its init/],
  ["a result before init", { event: "result", result: { status: "SUCCESS" } }, /result event before its init/],
  ["a result without a status before init", { event: "result", result: {} }, /result event before its init/],
  ["a result with a status that is no text before init", { event: "result", result: { status: 7 } }, /result event before its init/],
  ["an init after a failed result", { event: "result", result: { status: "ERROR" } }, /init event after its result/, []]
]) {
  test(`${name} stops the run before the message is sent`, async () => {
    const run = launch({ preInit: [{ event }, ...then] });
    await run.client.exitPromise;

    assert.match(run.client.protocolError.message, expected);
    assert.equal(run.stdin(), undefined);
  });
}

test("a failed result before init stays the reason when agy exits after the start limit and the time limit", async () => {
  const run = launch({ preInit: [{ result: { status: "ERROR", error: "no login" } }, { sleep: 3000 }, { exit: 1 }] }, { initTimeoutMs: 2000, timeoutMs: 2000, resultGraceMs: 20000 });
  const exit = await run.client.exitPromise;

  assert.deepEqual([exit.exitCode, run.client.protocolError, run.client.result?.error], [1, null, "no login"]);
});

test("output that cannot be read fails a run and a short command, and stops agy", async () => {
  // This stop ends after the time limits.
  const slowStop = (pid) => new Promise((resolve) => setTimeout(resolve, 1500)).then(() => terminateProcessTree(pid));
  for (const name of ["stdout", "stderr"]) {
    const run = launch({ actions: [{ hang: true }] }, { initTimeoutMs: 1000, timeoutMs: 1000, terminateImpl: slowStop });
    run.client.proc[name].destroy(new Error("read failed"));
    await run.client.exitPromise;
    assert.match(run.client.protocolError.message, /output of `agy` could not be read: read failed/);
    assert.ok(!isAlive(run.client.proc.pid));

    const breakOutput = ({ process: child }) => setImmediate(() => child[name].destroy(new Error("read failed")));
    subscribe("child_process", breakOutput);
    const started = runShortCommand(makeTempDir(), { command: process.execPath, args: ["-e", "setTimeout(() => {}, 60000)"], timeoutMs: 1000, terminateImpl: slowStop });
    unsubscribe("child_process", breakOutput);
    const result = await started;
    assert.match(result.error.message, /could not be read: read failed/);
    assert.equal(result.timedOut, false);
    assert.ok(!isAlive(result.pid));
  }
});

test("a short command whose output cannot be read and whose stop fails gives the read error first, then the process", async () => {
  let pid;
  const breakOutput = ({ process: child }) => setImmediate(() => child.stdout.destroy(new Error("read failed")));
  subscribe("child_process", breakOutput);
  const started = runShortCommand(makeTempDir(), {
    command: process.execPath,
    args: ["-e", "setTimeout(() => {}, 60000)"],
    timeoutMs: 20000,
    terminateImpl: async (target) => {
      pid = target;
      throw new Error("access denied");
    }
  });
  unsubscribe("child_process", breakOutput);
  const result = await started;
  await terminateProcessTree(pid);

  assert.equal(
    result.error.message,
    `The output of \`agy\` could not be read: read failed. \`agy\` could not be stopped (process ${pid}): access denied`
  );
  assert.equal(result.stopError.message, "access denied");
});

test("a failed stop shows no part of the API key", async () => {
  await withEnv({ GEMINI_API_KEY: "marker-key-value" }, () => {
    for (const exitCode of [null, 0]) {
      const { message } = describeFailedStop({ pid: 7, exitCode, signalCode: null }, new Error("denied by marker-key-value, marker-key-va"));
      assert.ok(message.endsWith("denied by [GEMINI_API_KEY], [GEMINI_API_KEY]"), message);
    }
  });
});

// The API key check has the same limit for its start and for the whole run.
test("agy that prints no init is stopped, and that is the reason also when the run limit is the same", async () => {
  const run = launch("no-init", { initTimeoutMs: 1000, timeoutMs: 1000 });
  await run.client.exitPromise;

  assert.equal(run.client.protocolError.message, "`agy` did not start within 1 s.");
  assert.ok(!isAlive(run.client.proc.pid));
});

test("a run that ends before its result keeps the exit code and stderr", async () => {
  const run = launch("cut-off");
  const exit = await run.client.exitPromise;

  assert.deepEqual([exit.exitCode, run.client.result, run.client.stderr.trim()], [3, null, "connection lost"]);
});

test("close stops a running tree, also the child of agy", async () => {
  const run = launch({ actions: [{ hold: true }, { hang: true }] });
  await waitFor(() => readFakeAgyRuns(run.binDir)[0]?.child);
  const { child } = readFakeAgyRuns(run.binDir)[0];

  await run.client.close();

  await waitFor(() => !isAlive(run.client.proc.pid) && !isAlive(child));
});

test("agy that stays after its result is stopped, and the result stays", async () => {
  const run = launch("hang-after-result", { resultGraceMs: 200 });
  await run.client.exitPromise;

  assert.deepEqual([run.client.forcedExit, run.client.protocolError, run.client.result.status], [true, null, "SUCCESS"]);
});

test("the run limit fails the run, also after a result", async () => {
  for (const behavior of ["hang", "hang-after-result"]) {
    const run = launch(behavior, { timeoutMs: 1500 });
    await run.client.exitPromise;

    assert.equal(run.client.protocolError.message, "`agy` timed out after 1.5 s.");
  }
});

test("agy that ends before init while its child keeps the output open names that, also when the start limit passes", async () => {
  const run = launch({ preInit: [{ hold: true }, { exit: 0 }] }, { initTimeoutMs: 3000, resultGraceMs: 4000 });
  await run.client.exitPromise;
  await terminateProcessTree(readFakeAgyRuns(run.binDir)[0].child);

  assert.match(run.client.protocolError.message, /kept its output open/);
});

test("agy that ends while its child keeps the output open fails the run", async () => {
  for (const actions of [[{ hold: true }], [{ hold: true }, SUCCESS]]) {
    const stopped = [];
    const run = launch({ actions }, { resultGraceMs: 300, terminateImpl: async (pid) => stopped.push(pid) });
    const exit = await run.client.exitPromise;
    const { child } = readFakeAgyRuns(run.binDir)[0];

    try {
      assert.equal(exit.exitCode, 0);
      // The pid of an ended agy can belong to another program.
      assert.deepEqual(stopped, []);
      assert.match(run.client.protocolError.message, /kept its output open/);
      assert.equal(run.client.childMayRun, IS_WINDOWS);
      if (!IS_WINDOWS) {
        await waitFor(() => !isAlive(child));
      }
    } finally {
      await terminateProcessTree(child);
    }
  }
});

test(
  "a child that outlives agy with no pipe open is stopped before the run ends",
  { skip: IS_WINDOWS && "Windows cannot find the child of an ended process" },
  async () => {
    const run = launch({ actions: [{ hold: "closed" }, SUCCESS] });
    await run.client.exitPromise;

    assert.equal(run.client.protocolError, null);
    await waitFor(() => !isAlive(readFakeAgyRuns(run.binDir)[0].child), 5000);
  }
);

test("a kill that does not end agy is a failed stop, and close does not wait for ever", async () => {
  const run = launch("hang", { initTimeoutMs: 60000, onEvent: null, terminateImpl: async () => ({ attempted: true, delivered: true }) });
  await waitFor(() => run.stdin());

  await assert.rejects(run.client.close(), /still runs 5 s after it was killed/);
  await terminateProcessTree(run.client.proc.pid);
});

test("a stop that fails ends the run, and close reports it", async () => {
  const run = launch("hang", {
    initTimeoutMs: 60000,
    onEvent: null,
    terminateImpl: async () => {
      throw new Error("access denied");
    }
  });
  await waitFor(() => run.stdin());

  await assert.rejects(run.client.close(), /access denied/);
  const exit = await run.client.exitPromise;
  assert.equal(exit.error.message, "`agy` could not be stopped: access denied");
  assert.ok(isAlive(run.client.proc.pid));

  await terminateProcessTree(run.client.proc.pid);
});

test("a program that does not exist gives its start error", async () => {
  const run = launch("ok", { command: path.join(makeTempDir(), "no-such-program") });
  const exit = await run.client.exitPromise;

  assert.equal(exit.error.code, "ENOENT");
});

test("a short command gives its output and its exit code", async () => {
  const result = await runShortCommand(makeTempDir(), {
    command: process.execPath,
    args: ["-e", "console.log(process.argv[1]); console.error('e'); process.exitCode = 5", 'a "b" & c'],
    timeoutMs: 20000
  });

  assert.deepEqual(
    [result.exitCode, result.stdout.trim(), result.stderr.trim(), result.timedOut, result.error, result.stopError],
    [5, 'a "b" & c', "e", false, null, null]
  );
});

test("a short command that hangs is stopped at its limit, also when the stop fails", async () => {
  let pid;
  for (const fails of [false, true]) {
    const result = await runShortCommand(makeTempDir(), {
      command: process.execPath,
      args: ["-e", "setInterval(() => {}, 1000)"],
      timeoutMs: 300,
      terminateImpl: async (target) => {
        pid = target;
        if (fails) {
          throw new Error("access denied");
        }
        await terminateProcessTree(target);
      }
    });

    assert.deepEqual([result.timedOut, result.exitCode, result.stopError?.message], [true, null, fails ? "access denied" : undefined]);
  }
  await terminateProcessTree(pid);
});

test("a short command that ended while its child keeps the output open ends at its limit, with no signal to its pid", async () => {
  const stopped = [];
  const child = 'require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: ["ignore", "inherit", "inherit"], detached: process.platform === "win32", windowsHide: true })';
  const result = await runShortCommand(makeTempDir(), {
    command: process.execPath,
    args: ["-e", `const child = ${child}; child.unref(); console.log(child.pid);`],
    timeoutMs: 1500,
    terminateImpl: async (pid) => stopped.push(pid)
  });
  const pid = Number(result.stdout.trim());

  try {
    assert.equal(result.timedOut, true);
    assert.deepEqual(stopped, []);
    assert.equal(result.stopError?.message, IS_WINDOWS ? "it has ended, but a program that it started can still run" : undefined);
    if (!IS_WINDOWS) {
      await waitFor(() => !isAlive(pid));
    }
  } finally {
    await terminateProcessTree(pid);
  }
});

test("a short command that ends just before its stop is reported only when its child keeps the output open", { skip: !IS_WINDOWS && "Only Windows cannot find such a child" }, async () => {
  const child = 'require("child_process").spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: ["ignore", "inherit", "inherit"], detached: true, windowsHide: true })';
  for (const [start, expected] of [
    ["", undefined],
    [`console.log(${child}.pid);`, "it has ended, but a program that it started can still run"]
  ]) {
    const result = await runShortCommand(makeTempDir(), {
      command: process.execPath,
      args: ["-e", `${start} setInterval(() => {}, 1000)`],
      timeoutMs: 1500,
      terminateImpl: async (pid) => {
        process.kill(pid);
        await waitFor(() => !isAlive(pid));
        return { delivered: false };
      }
    });
    if (start) {
      await terminateProcessTree(Number(result.stdout.trim()));
    }

    assert.deepEqual([result.timedOut, result.stopError?.message], [true, expected]);
  }
});

test("a stop that fails after the command has ended is still reported", async () => {
  const result = await runShortCommand(makeTempDir(), {
    command: process.execPath,
    args: ["-e", "setInterval(() => {}, 1000)"],
    timeoutMs: 300,
    terminateImpl: async (pid) => {
      await terminateProcessTree(pid);
      await waitFor(() => closedPids.has(pid));
      throw new Error("access denied");
    }
  });

  assert.deepEqual([result.timedOut, result.stopError?.message], [true, "access denied"]);
});

// Each script prints the pid of its child, fails to stop it, and must then end by itself.
test("the companion can exit after a failed stop while its child still runs", () => {
  const failedStop = 'terminateImpl: async () => { throw new Error("access denied"); }';
  const child = 'command: process.execPath, args: ["-e", "console.log(process.pid); setInterval(() => {}, 1000)"]';
  for (const body of [
    `const run = await lib.runShortCommand(".", { ${child}, timeoutMs: 1500, ${failedStop} }); console.log(run.stdout.trim());`,
    `const client = lib.AgyPrintModeClient.start(".", { ${child}, message: "", onInit() {}, ${failedStop} });
     console.log(client.proc.pid); await client.exitPromise;`
  ]) {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", `const lib = await import(${JSON.stringify(PRINT_MODE)}); ${body}`], {
      cwd: makeTempDir(),
      encoding: "utf8",
      timeout: 20000,
      windowsHide: true
    });
    const pid = Number(result.stdout.trim());

    assert.equal(result.status, 0, result.stderr);
    // On Windows, Node ends its child with itself.
    if (!IS_WINDOWS) {
      assert.ok(isAlive(pid), result.stdout);
      process.kill(pid, "SIGKILL");
    }
  }
});

test("a companion that cannot stop its agy after a signal names the process", { skip: IS_WINDOWS && "Windows has no such signal" }, async () => {
  const binDir = makeTempDir();
  const { scriptPath } = installFakeAgy(binDir, "version-hang");
  const script = `import { runShortCommand } from ${JSON.stringify(PRINT_MODE)};
    await runShortCommand(".", { command: process.execPath, args: [${JSON.stringify(scriptPath)}, "--version"], timeoutMs: 60000,
      terminateImpl: async () => { throw new Error("access denied to marker-key-value, marker-key-va"); } });`;
  const env = buildEnv(binDir, { GEMINI_API_KEY: "marker-key-value" });
  const companion = spawn(process.execPath, ["--input-type=module", "-e", script], { env, stdio: ["ignore", "ignore", "pipe"] });
  let errors = "";
  companion.stderr.on("data", (chunk) => (errors += chunk));
  const exited = new Promise((resolve) => companion.on("close", resolve));
  await waitFor(() => readFakeAgyCalls(binDir).length > 0);
  const { pid } = readFakeAgyCalls(binDir)[0];
  companion.kill("SIGTERM");

  assert.equal(await exited, 143);
  assert.ok(errors.includes(`could not be stopped (process ${pid}): access denied`), errors);
  assert.ok(!errors.includes("marker-key"), errors);
  await terminateProcessTree(pid);
});

test("after a signal, a failed stop of an agy that has ended names its children, not agy", { skip: IS_WINDOWS && "Windows has no such signal" }, async () => {
  for (const [fields, expected] of [
    ["{ orphans: true, stillRunning: [4242] }", /has ended, but process 4242, which it started, could not be stopped/],
    ["{}", /has ended, but its stop failed, so a program that it started can still run: access denied/]
  ]) {
    const binDir = makeTempDir();
    const { scriptPath } = installFakeAgy(binDir, "version-hang");
    const script = `import { runShortCommand } from ${JSON.stringify(PRINT_MODE)};
      const terminateImpl = async (pid) => {
        process.kill(pid, "SIGKILL");
        while (true) {
          try { process.kill(pid, 0); } catch { break; }
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        throw Object.assign(new Error("access denied"), ${fields});
      };
      await runShortCommand(".", { command: process.execPath, args: [${JSON.stringify(scriptPath)}, "--version"], timeoutMs: 60000, terminateImpl });`;
    const companion = spawn(process.execPath, ["--input-type=module", "-e", script], { env: buildEnv(binDir), stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    companion.stderr.on("data", (chunk) => (errors += chunk));
    const exited = new Promise((resolve) => companion.on("close", resolve));
    await waitFor(() => readFakeAgyCalls(binDir).length > 0);
    companion.kill("SIGTERM");

    assert.equal(await exited, 143);
    assert.match(errors, expected);
    assert.ok(!errors.includes(`process ${readFakeAgyCalls(binDir)[0].pid}`), errors);
  }
});

test(
  "a companion that is stopped stops its agy, and starts no other",
  { skip: IS_WINDOWS && "Windows stops the tree with taskkill /T" },
  async () => {
    for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130]]) {
      const binDir = makeTempDir();
      const { scriptPath } = installFakeAgy(binDir, "version-hang");
      const file = writeText(
        path.join(makeTempDir(), "stopped.mjs"),
        `import { runShortCommand } from ${JSON.stringify(PRINT_MODE)};
         const check = () => runShortCommand(".", { command: process.execPath, args: [${JSON.stringify(scriptPath)}, "--version"], timeoutMs: 60000 });
         await check();
         const second = await check();
         console.log(second.error.message);`
      );
      const companion = spawn(process.execPath, [file], { env: buildEnv(binDir), stdio: ["ignore", "pipe", "inherit"] });
      let output = "";
      companion.stdout.on("data", (chunk) => (output += chunk));
      const exited = new Promise((resolve) => companion.on("close", resolve));
      await waitFor(() => readFakeAgyCalls(binDir).length > 0);

      companion.kill(signal);

      assert.equal(await exited, code, signal);
      assert.match(output, /The companion is stopping/);
      const calls = readFakeAgyCalls(binDir);
      assert.equal(calls.length, 1);
      await waitFor(() => !isAlive(calls[0].pid));
    }
  }
);
