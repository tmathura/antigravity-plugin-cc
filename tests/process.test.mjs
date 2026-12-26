// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: renamed for the
// antigravity plugin; adds tests for no shell, resolveLauncher, the process tree kill,
// runCommandStreaming and the marks of stored pids.
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { EventEmitter } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import assert from "node:assert/strict";

import {
  binaryAvailable,
  holdChild,
  isKnownReuse,
  markProcess,
  markSelf,
  resolveLauncher,
  runCommand,
  runCommandAsync,
  runCommandChecked,
  runCommandStreaming,
  terminateProcessTree
} from "../plugins/antigravity/scripts/lib/process.mjs";
import { FAKE_AGY_VERSION, buildEnv, installFakeAgy } from "./fake-agy-fixture.mjs";
import { deadPid, makeTempDir } from "./helpers.mjs";

const isWindows = process.platform === "win32";
const NPM_SHIM = [
  "@ECHO off",
  "GOTO start",
  ":find_dp0",
  "SET dp0=%~dp0",
  "EXIT /b",
  ":start",
  "SETLOCAL",
  "CALL :find_dp0",
  "",
  'IF EXIST "%dp0%\\node.exe" (',
  '  SET "_prog=%dp0%\\node.exe"',
  ") ELSE (",
  '  SET "_prog=node"',
  "  SET PATHEXT=%PATHEXT:;.JS;=;%",
  ")",
  "",
  'endLocal & goto #_undefined_# 2>NUL || title %COMSPEC% & "%_prog%"  "%dp0%\\node_modules\\@example\\agy\\npm-loader.js" %*',
  ""
].join("\r\n");

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

async function waitFor(predicate, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) {
      throw new Error(`Condition not met within ${timeoutMs} ms`);
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

function startNode(source, options = {}) {
  const child = spawn(process.execPath, ["-e", source], {
    detached: options.detached ?? false,
    stdio: ["ignore", "pipe", "inherit"],
    windowsHide: true
  });
  const exited = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
  const firstLine = new Promise((resolve) => {
    let buffer = "";
    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      if (buffer.includes("\n")) {
        resolve(buffer.split("\n")[0].trim());
      }
    });
  });
  return { child, exited, firstLine };
}

function makeDir(root, name) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function writeFile(filePath, content = "") {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function envWithPath(pathValue) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== "PATH"));
  return { ...env, PATH: pathValue };
}

test("terminateProcessTree uses taskkill on Windows", async () => {
  let captured = null;
  const outcome = await terminateProcessTree(1234, {
    platform: "win32",
    runCommandImpl(command, args) {
      captured = { command, args };
      return {
        command,
        args,
        status: 0,
        signal: null,
        stdout: "",
        stderr: "",
        error: null
      };
    },
    killImpl() {
      throw new Error("kill fallback should not run");
    }
  });

  assert.deepEqual(captured, {
    command: "taskkill",
    args: ["/PID", "1234", "/T", "/F"]
  });
  assert.equal(outcome.delivered, true);
  assert.equal(outcome.method, "taskkill");
});

test("terminateProcessTree on Windows lets stops started together run at the same time", async () => {
  const started = [];
  const finishers = [];
  const runCommandImpl = (command, args) => {
    started.push(args[1]);
    return new Promise((resolve) => {
      finishers.push(() => resolve({ command, args, status: 0, signal: null, stdout: "", stderr: "", error: null }));
    });
  };
  const killImpl = () => {
    throw new Error("kill fallback should not run");
  };

  const stops = [1234, 5678].map((pid) => terminateProcessTree(pid, { platform: "win32", runCommandImpl, killImpl }));
  assert.deepEqual(started, ["1234", "5678"]);
  for (const finish of finishers) {
    finish();
  }

  const outcomes = await Promise.all(stops);
  assert.deepEqual(outcomes.map((outcome) => [outcome.delivered, outcome.method]), [[true, "taskkill"], [true, "taskkill"]]);
});

test("terminateProcessTree on Windows falls back to kill when taskkill cannot be found", async () => {
  const calls = [];
  const outcome = await terminateProcessTree(1234, {
    platform: "win32",
    cwd: makeTempDir(),
    env: envWithPath(makeTempDir()),
    killImpl(pid, signal) {
      calls.push([pid, signal]);
    }
  });

  assert.deepEqual(calls, [[1234, undefined]]);
  assert.deepEqual(outcome, { attempted: true, delivered: true, method: "kill" });
});

test("terminateProcessTree on Windows rejects with a taskkill start error other than a missing command", async () => {
  const failure = Object.assign(new Error("spawn taskkill EPERM"), { code: "EPERM" });

  await assert.rejects(
    terminateProcessTree(1234, {
      platform: "win32",
      runCommandImpl: async (command, args) => ({ command, args, status: null, signal: null, stdout: "", stderr: "", error: failure }),
      killImpl() {
        throw new Error("kill fallback should not run");
      }
    }),
    failure
  );
});

test("terminateProcessTree treats missing Windows processes as already stopped", async () => {
  const outcome = await terminateProcessTree(1234, {
    platform: "win32",
    runCommandImpl(command, args) {
      return {
        command,
        args,
        status: 128,
        signal: null,
        stdout: "ERROR: The process \"1234\" not found.",
        stderr: "",
        error: null
      };
    }
  });

  assert.equal(outcome.attempted, true);
  assert.equal(outcome.method, "taskkill");
  assert.equal(outcome.result.status, 128);
  assert.match(outcome.result.stdout, /not found/i);
});

// PID 1000 is the caller, so it stays alive; 2222 was stopped, and its pid may be reused at once.
const TASKKILL_CHILD_FAILURE = [
  "SUCCESS: The process with PID 2222 (child process of PID 1234) has been terminated.",
  "ERROR: The process with PID 5678 (child process of PID 1234) could not be terminated.",
  "Reason: The operation attempted is not supported.",
  "SUCCESS: The process with PID 1234 (child process of PID 1000) has been terminated."
].join("\r\n");

function failedTaskkill(command, args) {
  return { command, args, status: 128, signal: null, stdout: "", stderr: TASKKILL_CHILD_FAILURE, error: null };
}

test("terminateProcessTree reports success when taskkill names children that exit during the wait", async () => {
  const checks = new Map();
  const outcome = await terminateProcessTree(1234, {
    platform: "win32",
    runCommandImpl: failedTaskkill,
    killImpl(pid, signal) {
      assert.equal(signal, 0);
      checks.set(pid, (checks.get(pid) ?? 0) + 1);
      // The child is still exiting at the first check; the caller and a reused pid stay alive.
      if ((pid === 5678 && checks.get(pid) === 1) || pid === 1000 || pid === 2222) {
        return true;
      }
      throw Object.assign(new Error("no such process"), { code: "ESRCH" });
    }
  });

  assert.equal(outcome.delivered, true);
  assert.equal(outcome.method, "taskkill");
  assert.deepEqual([...checks.keys()].sort(), [1234, 5678]);
  assert.equal(checks.get(5678), 2);
});

test("terminateProcessTree reports a failed taskkill for a named process that stays alive", async () => {
  await assert.rejects(
    terminateProcessTree(1234, {
      platform: "win32",
      forceKillAfterMs: 100,
      runCommandImpl: failedTaskkill,
      killImpl(pid) {
        if (pid === 5678) {
          return true;
        }
        throw Object.assign(new Error("no such process"), { code: "ESRCH" });
      }
    }),
    (error) => {
      assert.match(error.message, /^taskkill \/PID 1234 \/T \/F: exit=128: .*could not be terminated/s);
      assert.match(error.message, /Still running: PID 5678\.$/);
      return true;
    }
  );
});

test("terminateProcessTree checks every named process even when taskkill also reports a missing one", async () => {
  const output = [
    'ERROR: The process "1234" not found.',
    "ERROR: The process with PID 5678 (child process of PID 1234) could not be terminated.",
    "Reason: Access is denied."
  ].join("\r\n");
  const aliveOnly = (living) => (pid) => {
    if (living.includes(pid)) {
      return true;
    }
    throw Object.assign(new Error("no such process"), { code: "ESRCH" });
  };
  const run = (command, args) => ({ command, args, status: 128, signal: null, stdout: output, stderr: "", error: null });

  await assert.rejects(
    terminateProcessTree(1234, { platform: "win32", forceKillAfterMs: 100, runCommandImpl: run, killImpl: aliveOnly([5678]) }),
    /Still running: PID 5678\.$/
  );
  await assert.rejects(
    terminateProcessTree(1234, { platform: "win32", forceKillAfterMs: 100, runCommandImpl: failedTaskkill, killImpl: aliveOnly([1234]) }),
    /Still running: PID 1234\.$/
  );
});

test("a failed taskkill marks whether only children whose root has exited are left", async () => {
  const aliveOnly = (living) => (pid) => {
    if (living.includes(pid)) {
      return true;
    }
    throw Object.assign(new Error("no such process"), { code: "ESRCH" });
  };
  const stop = (living) =>
    terminateProcessTree(1234, { platform: "win32", forceKillAfterMs: 100, runCommandImpl: failedTaskkill, killImpl: aliveOnly(living) });

  await assert.rejects(stop([5678]), (error) => {
    assert.equal(error.orphans, true);
    assert.deepEqual(error.stillRunning, [5678]);
    return true;
  });
  await assert.rejects(stop([1234, 5678]), (error) => {
    assert.equal(error.orphans, false);
    assert.deepEqual(error.stillRunning, [1234, 5678]);
    return true;
  });
});

test("terminateProcessTree reports a failed taskkill whose output names no process", async () => {
  const run = (command, args) => ({ command, args, status: 1, signal: null, stdout: "", stderr: "FEHLER: Zugriff verweigert.", error: null });

  await assert.rejects(
    terminateProcessTree(1234, {
      platform: "win32",
      runCommandImpl: run,
      killImpl() {
        throw Object.assign(new Error("no such process"), { code: "ESRCH" });
      }
    }),
    (error) => {
      assert.equal(error.message, "taskkill /PID 1234 /T /F: exit=1: FEHLER: Zugriff verweigert.");
      return true;
    }
  );
});

test("terminateProcessTree on Windows gives taskkill the time to its deadline, or 12 s without one", async () => {
  const limits = [];
  const runCommandImpl = (command, args, options) => {
    limits.push(options.timeoutMs);
    return { command, args, status: 0, signal: null, stdout: "", stderr: "", error: null };
  };

  await terminateProcessTree(1234, { platform: "win32", deadline: Date.now() + 1000, forceKillAfterMs: 10, runCommandImpl });
  await terminateProcessTree(1234, { platform: "win32", forceKillAfterMs: 10, runCommandImpl });
  await terminateProcessTree(1234, { platform: "win32", deadline: Number.NaN, runCommandImpl });

  assert.ok(limits[0] > 0 && limits[0] <= 1000, `${limits[0]} ms`);
  assert.deepEqual(limits.slice(1), [12000, 12000]);
});

// Compares the time that taskkill needs with its limit, so that no test has to wait.
const taskkillThatNeeds = (neededMs) => async (command, args, options) => {
  const result = { command, args, status: 0, signal: null, stdout: "", stderr: "", error: null };
  if (neededMs <= options.timeoutMs) {
    return result;
  }
  const error = Object.assign(new Error(`${command} ${args.join(" ")} did not end within ${options.timeoutMs} ms.`), {
    code: "ETIMEDOUT"
  });
  return { ...result, status: null, error };
};

test("terminateProcessTree on Windows counts a taskkill that needs 10 s as a stop", async () => {
  const outcome = await terminateProcessTree(1234, {
    platform: "win32",
    runCommandImpl: taskkillThatNeeds(10000),
    killImpl: () => true
  });

  assert.deepEqual([outcome.delivered, outcome.method], [true, "taskkill"]);
});

test("terminateProcessTree on Windows rejects when taskkill never ends and the process still runs", async () => {
  await assert.rejects(
    terminateProcessTree(1234, {
      platform: "win32",
      runCommandImpl: taskkillThatNeeds(Number.POSITIVE_INFINITY),
      killImpl: () => true
    }),
    { code: "ETIMEDOUT", message: "taskkill /PID 1234 /T /F did not end within 12000 ms." }
  );
});

test("terminateProcessTree on Windows rejects when taskkill runs out of time, unless the root has exited", async () => {
  const timedOut = Object.assign(new Error("taskkill /PID 1234 /T /F did not end within 1000 ms."), { code: "ETIMEDOUT" });
  const stop = (killImpl) =>
    terminateProcessTree(1234, {
      platform: "win32",
      deadline: Date.now() + 1000,
      runCommandImpl: async (command, args) => ({ command, args, status: null, signal: null, stdout: "", stderr: "", error: timedOut }),
      killImpl
    });

  await assert.rejects(
    stop((pid, signal) => {
      assert.deepEqual([pid, signal], [1234, 0]);
      return true;
    }),
    timedOut
  );
  // The pid may be reused, so a retry must not get it.
  const outcome = await stop(() => {
    throw Object.assign(new Error("no such process"), { code: "ESRCH" });
  });
  assert.deepEqual([outcome.delivered, outcome.method, outcome.result.error], [true, "taskkill", timedOut]);
});

test("a timed-out taskkill whose root has exited still names a child it reported that stays alive", async () => {
  const timedOut = Object.assign(new Error("taskkill /PID 1234 /T /F did not end within 1000 ms."), { code: "ETIMEDOUT" });
  // The last line was cut off by the stop; PID 56 is another program.
  const output = `${TASKKILL_CHILD_FAILURE}\r\nERROR: The process with PID 56`;
  const stop = (living) =>
    terminateProcessTree(1234, {
      platform: "win32",
      deadline: Date.now() + 1000,
      runCommandImpl: async (command, args) => ({
        command,
        args,
        status: null,
        signal: null,
        stdout: "",
        stderr: output,
        error: timedOut
      }),
      killImpl(pid) {
        if (living.includes(pid)) {
          return true;
        }
        throw Object.assign(new Error("no such process"), { code: "ESRCH" });
      }
    });

  await assert.rejects(stop([5678, 56]), (error) => {
    assert.equal(error.orphans, true);
    assert.deepEqual(error.stillRunning, [5678]);
    assert.match(error.message, /did not end within 1000 ms\.\nStill running: PID 5678\.$/);
    return true;
  });
  const outcome = await stop([56]);
  assert.equal(outcome.delivered, true);
});

test("terminateProcessTree on Windows starts no taskkill when its deadline has passed", async () => {
  const stop = (deadline, killImpl) =>
    terminateProcessTree(1234, {
      platform: "win32",
      deadline,
      runCommandImpl() {
        throw new Error("taskkill should not start");
      },
      killImpl
    });
  const alive = (pid, signal) => {
    assert.deepEqual([pid, signal], [1234, 0]);
    return true;
  };

  // An exited pid may be reused, so it counts as gone and the caller clears it.
  const gone = await stop(Date.now() - 1000, () => {
    throw Object.assign(new Error("no such process"), { code: "ESRCH" });
  });
  assert.deepEqual(gone, { attempted: false, delivered: false, method: null });
  for (const deadline of [Date.now(), Date.now() - 1000]) {
    await assert.rejects(
      stop(deadline, alive),
      (error) => {
        assert.equal(error.code, "ETIMEDOUT");
        assert.equal(error.message, "taskkill /PID 1234 /T /F was not started: no time was left.");
        assert.equal(error.orphans, undefined);
        return true;
      }
    );
  }
});

test("terminateProcessTree on Windows ends the wait after a slow taskkill at its deadline", async () => {
  const started = Date.now();
  await assert.rejects(
    terminateProcessTree(1234, {
      platform: "win32",
      deadline: started + 1800,
      forceKillAfterMs: 5000,
      runCommandImpl: async (command, args) => {
        await delay(1500);
        return failedTaskkill(command, args);
      },
      killImpl(pid) {
        if (pid === 5678) {
          return true;
        }
        throw Object.assign(new Error("no such process"), { code: "ESRCH" });
      }
    }),
    /Still running: PID 5678\.$/
  );
  const elapsed = Date.now() - started;

  // A wait that started after taskkill would end at 3300 ms; one with no deadline at 6500 ms.
  assert.ok(elapsed < 3000, `${elapsed} ms`);
});

test("runCommand passes spaces and shell characters unchanged and ignores a shell option", () => {
  const args = ["a b", "x&y", "p|q", "s;t", "$HOME", "%PATH%", "say \"hi\"", "it's", "c^d"];

  const result = runCommand(
    process.execPath,
    ["-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)))", ...args],
    { shell: true }
  );

  assert.equal(result.error, null);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), args);
});

test("runCommand cannot start a Windows .cmd shim, because it never uses a shell", { skip: !isWindows }, () => {
  const result = runCommand("npm", ["--version"]);

  assert.equal(result.error?.code, "ENOENT");
});

test("runCommandChecked reports a non-zero exit with formatCommandFailure text", () => {
  assert.throws(
    () => runCommandChecked(process.execPath, ["-e", "process.stderr.write('boom'); process.exit(3)"]),
    (error) => error.message.includes("exit=3: boom") && error.message.startsWith(process.execPath)
  );
});

test("a command killed by a signal is not reported as a success", { skip: isWindows }, () => {
  const killSelf = ["-e", "process.kill(process.pid, 'SIGTERM'); setInterval(() => {}, 1000)"];

  const result = runCommand(process.execPath, killSelf);

  assert.equal(result.status, null);
  assert.equal(result.signal, "SIGTERM");
  assert.throws(() => runCommandChecked(process.execPath, killSelf), /signal=SIGTERM/);
  assert.deepEqual(binaryAvailable(process.execPath, killSelf), { available: false, detail: "signal SIGTERM" });
});

test("runCommandAsync gives the exit status and the output of a command that fails", async () => {
  const result = await runCommandAsync(process.execPath, [
    "-e",
    "process.stdout.write('out é'); process.stderr.write('err é'); process.exit(3)"
  ]);

  assert.deepEqual(result, {
    command: process.execPath,
    args: ["-e", "process.stdout.write('out é'); process.stderr.write('err é'); process.exit(3)"],
    status: 3,
    signal: null,
    stdout: "out é",
    stderr: "err é",
    error: null
  });
});

test("runCommandAsync reports a command killed by a signal with no exit status", { skip: isWindows }, async () => {
  const result = await runCommandAsync(process.execPath, ["-e", "process.kill(process.pid, 'SIGTERM'); setInterval(() => {}, 1000)"]);

  assert.equal(result.status, null);
  assert.equal(result.signal, "SIGTERM");
  assert.equal(result.error, null);
});

test("runCommandAsync reports a missing command as ENOENT with no exit status", async () => {
  const result = await runCommandAsync("antigravity-plugin-missing-command", []);

  assert.equal(result.status, null);
  assert.equal(result.error?.code, "ENOENT");
});

test("runCommandAsync rejects an argument that no command can receive, as runCommand throws", async () => {
  await assert.rejects(runCommandAsync(process.execPath, ["-e", "\0"]), { code: "ERR_INVALID_ARG_VALUE" });
});

test("runCommandAsync does not block the event loop while the command runs", async () => {
  let ticked = false;
  setImmediate(() => {
    ticked = true;
  });

  const result = await runCommandAsync(process.execPath, ["-e", ""]);

  assert.equal(result.status, 0);
  assert.equal(ticked, true);
});

test("runCommandAsync stops a command that runs past its time limit", async () => {
  const forever = ["-e", "console.log(process.pid); setInterval(() => {}, 1000)"];
  const started = Date.now();
  // Long enough for a slow runner to start node, which prints the pid.
  const result = await runCommandAsync(process.execPath, forever, { timeoutMs: 3000 });
  const elapsed = Date.now() - started;
  const pid = Number(result.stdout.trim());
  try {
    assert.equal(result.status, null);
    assert.equal(result.error?.code, "ETIMEDOUT");
    assert.match(result.error.message, /did not end within 3000 ms\.$/);
    // Timers can fire a little early.
    assert.ok(elapsed >= 2950 && elapsed < 8000, `${elapsed} ms`);
    assert.ok(pid > 0, result.stdout);
    await waitFor(() => !isAlive(pid));
  } finally {
    if (pid > 0 && isAlive(pid)) {
      process.kill(pid, "SIGKILL");
    }
  }

  // Node takes longer than 0 ms to start, and this command ends by itself if the kill misses it.
  const none = await runCommandAsync(process.execPath, ["-e", ""], { timeoutMs: 0 });
  assert.equal(none.error?.code, "ETIMEDOUT");
});

test("runCommandAsync leaves nothing that keeps its caller alive after it settles", () => {
  const moduleUrl = new URL("../plugins/antigravity/scripts/lib/process.mjs", import.meta.url).href;
  const source = `
import { runCommandAsync } from ${JSON.stringify(moduleUrl)};
const results = [
  await runCommandAsync(process.execPath, ["-e", ""], { timeoutMs: 60000 }),
  await runCommandAsync("antigravity-plugin-missing-command", [], { timeoutMs: 60000 }),
  await runCommandAsync(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { timeoutMs: 200 })
];
console.log(JSON.stringify(results.map((result) => result.error?.code ?? result.status)));
`;
  const started = Date.now();
  // A timer or a pipe left behind would keep the caller running for the full 60 s.
  const caller = spawnSync(process.execPath, ["--input-type=module", "-e", source], { encoding: "utf8", timeout: 30000 });
  const elapsed = Date.now() - started;

  assert.equal(caller.status, 0, caller.stderr);
  assert.deepEqual(JSON.parse(caller.stdout), [0, "ENOENT", "ETIMEDOUT"]);
  assert.ok(elapsed < 15000, `${elapsed} ms`);
});

test("terminateProcessTree never signals for a pid that is not a positive integer", async () => {
  for (const pid of [0, -5, 1.5, Number.NaN, undefined]) {
    const outcome = await terminateProcessTree(pid, {
      platform: "linux",
      killImpl() {
        throw new Error(`signalled for pid ${pid}`);
      }
    });

    assert.deepEqual(outcome, { attempted: false, delivered: false, method: null });
  }
});

test("terminateProcessTree signals the process itself when it leads no group", async () => {
  const calls = [];
  const outcome = await terminateProcessTree(1234, {
    platform: "linux",
    killImpl(target, signal) {
      calls.push([target, signal]);
      if (target === -1234 || signal === 0) {
        throw Object.assign(new Error("no such process"), { code: "ESRCH" });
      }
    }
  });

  assert.deepEqual(calls, [
    [-1234, "SIGTERM"],
    [1234, "SIGTERM"],
    [1234, 0]
  ]);
  assert.equal(outcome.delivered, true);
  assert.equal(outcome.method, "process");
});

test("terminateProcessTree reports a group it is not allowed to signal", async () => {
  const calls = [];

  await assert.rejects(
    terminateProcessTree(1234, {
      platform: "linux",
      killImpl(target, signal) {
        calls.push([target, signal]);
        throw Object.assign(new Error("operation not permitted"), { code: "EPERM" });
      }
    }),
    /operation not permitted/
  );
  // Only macOS gives EPERM for exited members, so elsewhere the leader is not tried.
  assert.deepEqual(calls, [[-1234, "SIGTERM"]]);
});

test("terminateProcessTree accepts the macOS EPERM for a group whose members have exited", async () => {
  const eperm = () => Object.assign(new Error("operation not permitted"), { code: "EPERM" });
  const esrch = () => Object.assign(new Error("no such process"), { code: "ESRCH" });

  // The leader has exited too: nothing is left to stop.
  const gone = await terminateProcessTree(1234, {
    platform: "darwin",
    killImpl(target) {
      throw target < 0 ? eperm() : esrch();
    }
  });
  assert.equal(gone.delivered, false);

  // The leader still runs, takes the signal and then exits; the group keeps answering EPERM.
  let leaderAlive = true;
  const calls = [];
  const stopped = await terminateProcessTree(1234, {
    platform: "darwin",
    forceKillAfterMs: 1000,
    killImpl(target, signal) {
      calls.push([target, signal]);
      if (target < 0) {
        throw eperm();
      }
      if (!leaderAlive) {
        throw esrch();
      }
      if (signal === "SIGTERM") {
        leaderAlive = false;
      }
    }
  });
  assert.equal(stopped.delivered, true);
  assert.ok(!calls.some(([, signal]) => signal === "SIGKILL"), JSON.stringify(calls));
});

test("terminateProcessTree sends SIGKILL to a leader that outlives SIGTERM when its group answers EPERM", async () => {
  const eperm = () => Object.assign(new Error("operation not permitted"), { code: "EPERM" });
  const run = (leaderKill) => {
    const calls = [];
    const outcome = terminateProcessTree(1234, {
      platform: "darwin",
      forceKillAfterMs: 50,
      killImpl(target, signal) {
        calls.push([target, signal]);
        if (target < 0) {
          throw eperm();
        }
        if (signal === "SIGKILL") {
          leaderKill();
        }
      }
    });
    return { calls, outcome };
  };

  const killed = run(() => {});
  await killed.outcome;
  assert.deepEqual(killed.calls.at(-1), [1234, "SIGKILL"]);

  const refused = run(() => {
    throw eperm();
  });
  await assert.rejects(refused.outcome, /operation not permitted/);
});

test("terminateProcessTree reports a process that is already gone", async () => {
  const outcome = await terminateProcessTree(1234, {
    platform: "linux",
    killImpl() {
      throw Object.assign(new Error("no such process"), { code: "ESRCH" });
    }
  });

  assert.equal(outcome.delivered, false);
  assert.equal(outcome.method, "process");
});

test("terminateProcessTree sends SIGKILL when the group outlives the wait", async () => {
  const calls = [];
  await terminateProcessTree(1234, {
    platform: "linux",
    forceKillAfterMs: 50,
    killImpl(target, signal) {
      calls.push([target, signal]);
    }
  });

  assert.deepEqual(calls[0], [-1234, "SIGTERM"]);
  assert.deepEqual(calls.at(-1), [-1234, "SIGKILL"]);
});

test("terminateProcessTree on macOS and Linux sends SIGKILL at its deadline", async () => {
  // With no deadline, the wait would last the default 5 s.
  for (const [offset, limit] of [
    [300, 3000],
    [-1000, 1000]
  ]) {
    const calls = [];
    const started = Date.now();
    await terminateProcessTree(1234, {
      platform: "linux",
      deadline: started + offset,
      killImpl(target, signal) {
        calls.push([target, signal]);
      }
    });
    const elapsed = Date.now() - started;

    assert.deepEqual(calls[0], [-1234, "SIGTERM"]);
    assert.deepEqual(calls.at(-1), [-1234, "SIGKILL"]);
    assert.ok(elapsed < limit, `${elapsed} ms`);
  }
});

test("terminateProcessTree kills a detached child and its grandchild", { skip: isWindows }, async () => {
  const { child, exited, firstLine } = startNode(
    `const { spawn } = require("node:child_process");
const grandchild = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });
console.log(grandchild.pid);
setInterval(() => {}, 1000);`,
    { detached: true }
  );
  const grandchildPid = Number(await firstLine);
  const startedAt = Date.now();

  const outcome = await terminateProcessTree(child.pid);

  assert.equal(outcome.method, "process-group");
  assert.equal((await exited).signal, "SIGTERM");
  // The caller's own child is reaped during the wait, so a child that obeys SIGTERM ends it early.
  assert.ok(Date.now() - startedAt < 4000, "waited for the full SIGKILL timeout");
  await waitFor(() => !isAlive(grandchildPid));
});

test("terminateProcessTree stops a child that leads no group", { skip: isWindows }, async () => {
  const { child, exited, firstLine } = startNode("console.log('ready'); setInterval(() => {}, 1000);");
  await firstLine;
  const startedAt = Date.now();

  const outcome = await terminateProcessTree(child.pid);

  assert.equal(outcome.method, "process");
  assert.equal((await exited).signal, "SIGTERM");
  assert.ok(Date.now() - startedAt < 4000, "waited for the full SIGKILL timeout");
});

test("terminateProcessTree sends SIGKILL to a child that ignores SIGTERM", { skip: isWindows }, async () => {
  const { child, exited, firstLine } = startNode(
    "process.on('SIGTERM', () => {}); console.log('ready'); setInterval(() => {}, 1000);",
    { detached: true }
  );
  await firstLine;

  await terminateProcessTree(child.pid, { forceKillAfterMs: 300 });

  assert.equal((await exited).signal, "SIGKILL");
});

test("terminateProcessTree kills a Windows tree, including a detached child whose parent runs", { skip: !isWindows }, async () => {
  const { child, exited, firstLine } = startNode(
    `const { spawn } = require("node:child_process");
const grandchild = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore", windowsHide: true });
console.log(grandchild.pid);
setInterval(() => {}, 1000);`
  );
  const grandchildPid = Number(await firstLine);

  const outcome = await terminateProcessTree(child.pid);

  assert.equal(outcome.method, "taskkill");
  assert.equal(outcome.delivered, true);
  await exited;
  await waitFor(() => !isAlive(grandchildPid));
});

const SAVED_AT = Date.UTC(2026, 11, 24, 10, 0, 0);
const fileTime = (ms) => String(BigInt(ms + 11644473600000) * 10000n);

// A stop of pid 1234 whose start time lookup gives the text, or the result object, and whose taskkill
// or signal ends the process.
async function stopMarked(mark, platform, lookup, options = {}) {
  let living = true;
  const commands = [];
  const signals = [];
  const outcome = await terminateProcessTree(1234, {
    platform,
    mark,
    runCommandImpl: async (command, args, commandOptions) => {
      commands.push({ command, args, options: commandOptions });
      const result = { command, args, status: 0, signal: null, stdout: "", stderr: "", error: null };
      if (command === "taskkill") {
        living = false;
        return result;
      }
      return { ...result, ...(typeof lookup === "string" ? { stdout: `${lookup}\n` } : lookup) };
    },
    killImpl(pid, signal) {
      if (!living) {
        throw Object.assign(new Error("no such process"), { code: "ESRCH" });
      }
      if (signal !== 0) {
        signals.push(signal);
        living = false;
      }
    },
    ...options
  }).catch((error) => ({ error }));
  return { outcome, commands, signals };
}

const REUSED = { attempted: false, delivered: false, method: null, reused: true };
const NEAR_SAVE = /^PID 1234 was not stopped, .*: it started at about the time of the save\.$/;

// What a stop did: "stopped", "reused", or "unsure" when the start is too close to the save.
function verdictOf({ outcome }) {
  if (outcome.error) {
    assert.match(outcome.error.message, NEAR_SAVE);
    return "unsure";
  }
  return outcome.reused ? "reused" : "stopped";
}

test("on Windows, a marked pid is stopped only while its pipe is there or its start is at most 50 ms later than the mark", async (t) => {
  t.mock.method(fs, "readdirSync", () => ["other", "held"]);
  const pipeThere = await stopMarked({ pipe: "held" }, "win32", {});
  assert.deepEqual(pipeThere.commands.map(({ command }) => command), ["taskkill"]);

  const holderEnded = await stopMarked({ pipe: "gone" }, "win32", {});
  assert.deepEqual([holderEnded.outcome, holderEnded.commands], [REUSED, []]);

  for (const [name, mark, start, verdict] of [
    ["started before the save", { savedAt: SAVED_AT }, fileTime(SAVED_AT - 1), "stopped"],
    ["started inside the slack", { pipe: "gone", savedAt: SAVED_AT }, String(BigInt(fileTime(SAVED_AT + 50)) + 9999n), "stopped"],
    ["started after the slack", { pipe: "gone", savedAt: SAVED_AT }, fileTime(SAVED_AT + 51), "unsure"],
    ["started 1 second later", { savedAt: SAVED_AT }, fileTime(SAVED_AT + 1000), "unsure"],
    ["started more than 1 second later", { pipe: "gone", savedAt: SAVED_AT }, fileTime(SAVED_AT + 1001), "reused"]
  ]) {
    const stop = await stopMarked(mark, "win32", start);
    const { commands } = stop;
    assert.equal(commands[0].command, `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`, name);
    assert.match(commands[0].args.at(-1), /Get-Process -Id 1234;/, name);
    assert.equal(commands[0].options.env.PSModulePath, `${process.env.SystemRoot}\\System32\\WindowsPowerShell\\v1.0\\Modules`, name);
    assert.deepEqual(commands.slice(1).map(({ command }) => command), verdict === "stopped" ? ["taskkill"] : [], name);
    assert.equal(verdictOf(stop), verdict, name);
  }
});

// Each look at the pipes gets the next list, and a look after the last list fails.
function mockPipeLists(t) {
  const state = { lists: [] };
  t.mock.method(fs, "readdirSync", () => {
    if (state.lists.length === 0) {
      throw new Error("no list");
    }
    return state.lists.shift();
  });
  return state;
}

test("a pipe that only the first list misses still proves that its process lives", async (t) => {
  const pipes = mockPipeLists(t);
  const mark = { pipe: "held" };

  pipes.lists = [["other"], ["other", "held"]];
  const { outcome, commands } = await stopMarked(mark, "win32", {});
  pipes.lists = [["other"], ["other", "held"]];
  const reuse = isKnownReuse(1234, mark, 1000);

  assert.deepEqual(
    { reused: outcome.reused ?? false, commands: commands.map(({ command }) => command), reuse },
    { reused: false, commands: ["taskkill"], reuse: false }
  );
});

test("a held child gets its pipe also when the first list misses the new pipe", { skip: !isWindows }, (t) => {
  const pipes = mockPipeLists(t);
  const { listen } = net.Server.prototype;
  t.mock.method(net.Server.prototype, "listen", function (address) {
    pipes.lists = [["other"], ["other", path.basename(address)]];
    return listen.call(this, address);
  });
  const child = Object.assign(new EventEmitter(), { pid: 1234 });
  holdChild(child);
  try {
    assert.deepEqual(Object.keys(markProcess(child.pid)), ["pipe", "savedAt"]);
  } finally {
    child.emit("exit");
  }
});

test("a second look at the pipes that fails stops nothing and proves nothing", async (t) => {
  const pipes = mockPipeLists(t);
  const mark = { pipe: "held" };

  pipes.lists = [["other"]];
  const { outcome, commands, signals } = await stopMarked(mark, "win32", {});
  pipes.lists = [["other"]];
  const reuse = isKnownReuse(1234, mark, 1000);

  assert.deepEqual(
    { error: outcome.error?.message, commands, signals, reuse },
    {
      error: "PID 1234 was not stopped, because the plugin could not check that it still belongs to the job: no list.",
      commands: [],
      signals: [],
      reuse: false
    }
  );
});

test("a pipe that two lists miss is gone, and no third list is read", async (t) => {
  const pipes = mockPipeLists(t);
  const mark = { pipe: "gone" };

  pipes.lists = [["other"], ["other"], ["gone"]];
  const { outcome, commands } = await stopMarked(mark, "win32", {});
  assert.deepEqual([outcome, commands, pipes.lists], [REUSED, [], [["gone"]]]);

  pipes.lists = [["other"], ["other"], ["gone"]];
  assert.equal(isKnownReuse(1234, mark, 1000), true);
  assert.deepEqual(pipes.lists, [["gone"]]);
});

test("on macOS, a marked pid is stopped only when its start is the same, or not later than the mark", async () => {
  const start = "Thu Dec 24 10:00:00 2026";
  for (const [name, mark, verdict] of [
    ["the same start", { start, savedAt: SAVED_AT }, "stopped"],
    ["another start", { start: "Thu Dec 24 09:59:59 2026", savedAt: SAVED_AT }, "reused"],
    ["no start, not later", { savedAt: SAVED_AT }, "stopped"],
    ["no start, 1 ms later", { savedAt: SAVED_AT - 1 }, "unsure"],
    ["no start, 1 second later", { savedAt: SAVED_AT - 1000 }, "unsure"],
    ["no start, more than 1 second later", { savedAt: SAVED_AT - 1001 }, "reused"]
  ]) {
    const stop = await stopMarked(mark, "darwin", start);
    const { commands, signals } = stop;
    assert.deepEqual(
      commands,
      [{ command: "/bin/ps", args: ["-o", "lstart=", "-p", "1234"], options: { env: { LC_ALL: "C", TZ: "UTC" }, timeoutMs: 5000 } }],
      name
    );
    assert.deepEqual(signals, verdict === "stopped" ? ["SIGTERM"] : [], name);
    assert.equal(verdictOf(stop), verdict, name);
  }
});

test("on Linux, the start comes from /proc and no command starts", async (t) => {
  const files = {
    "/proc/1234/stat": `1234 (a) b (c) S ${"0 ".repeat(18)}4550 0\n`,
    "/proc/sys/kernel/random/boot_id": "boot-id\n",
    "/proc/stat": `cpu 1 2\nbtime ${SAVED_AT / 1000 - 45}\nprocesses 9\n`
  };
  t.mock.method(fs, "readFileSync", (file) => files[file]);
  // 4550 ticks after a boot at SAVED_AT - 45 s is SAVED_AT + 500 ms.
  for (const [name, mark, verdict] of [
    ["the same start", { start: "boot-id 4550", savedAt: 1 }, "stopped"],
    ["another boot", { start: "old-boot-id 4550", savedAt: SAVED_AT * 2 }, "reused"],
    ["no start, not later", { savedAt: SAVED_AT + 500 }, "stopped"],
    ["no start, 1 ms later", { savedAt: SAVED_AT + 499 }, "unsure"],
    ["no start, 1 second later", { savedAt: SAVED_AT - 500 }, "unsure"],
    ["no start, more than 1 second later", { savedAt: SAVED_AT - 501 }, "reused"]
  ]) {
    const stop = await stopMarked(mark, "linux", {});
    assert.deepEqual([stop.commands, stop.signals], [[], verdict === "stopped" ? ["SIGTERM"] : []], name);
    assert.equal(verdictOf(stop), verdict, name);
  }
});

test("a mark with an unsure time only proves that a later process is another one", async () => {
  const mark = { savedAt: SAVED_AT, unsure: true };
  assert.deepEqual((await stopMarked(mark, "win32", fileTime(SAVED_AT + 1001))).outcome, REUSED);
  const { outcome, commands } = await stopMarked(mark, "win32", fileTime(SAVED_AT));
  assert.match(outcome.error.message, /^PID 1234 was not stopped, .*: an older version saved it\.$/);
  assert.equal(commands.length, 1);
});

test("a stop of an ended leader's group never signals the leader's pid, which a new process can have", async () => {
  const refusals = [
    ["linux", "ESRCH"],
    ["darwin", "ESRCH"],
    ["darwin", "EPERM"]
  ];
  for (const [platform, code] of refusals) {
    // The group answers the first signals, or none; the pid is back in use after the first check.
    for (const answered of [0, 1, 2]) {
      const signals = [];
      let checks = 0;
      const outcome = await terminateProcessTree(1234, {
        platform,
        mark: { savedAt: SAVED_AT },
        forceKillAfterMs: 0,
        killImpl(pid, signal) {
          if (pid > 0) {
            checks += 1;
            if (checks === 1) {
              throw Object.assign(new Error("no such process"), { code: "ESRCH" });
            }
          }
          signals.push([pid, signal]);
          if (pid < 0 && signals.length > answered) {
            throw Object.assign(new Error("no group"), { code });
          }
        }
      });
      assert.deepEqual(signals.filter(([pid]) => pid > 0), [], `${platform} ${code} ${answered}`);
      assert.equal(outcome.delivered, answered > 0, `${platform} ${code} ${answered}`);
    }
  }
});

test("a marked pid that no process has starts nothing on Windows, and still signals its group elsewhere", async () => {
  const signals = [];
  const stop = (platform) =>
    terminateProcessTree(1234, {
      platform,
      mark: { savedAt: SAVED_AT },
      runCommandImpl: () => assert.fail("no command should start"),
      killImpl(pid, signal) {
        if (pid > 0 || signals.length > 0) {
          throw Object.assign(new Error("no such process"), { code: "ESRCH" });
        }
        signals.push([pid, signal]);
      }
    });

  assert.deepEqual(await stop("win32"), { attempted: false, delivered: false, method: null });
  assert.equal((await stop("linux")).delivered, true);
  assert.deepEqual(signals, [[-1234, "SIGTERM"]]);
});

test("a marked pid whose start time cannot be read is not stopped, and the error names it", async () => {
  const timedOut = Object.assign(new Error("too slow"), { code: "ETIMEDOUT" });
  for (const [platform, lookup, reason] of [
    ["win32", { status: null, error: timedOut }, "its start time could not be read (ETIMEDOUT)"],
    ["win32", { status: 1 }, "its start time could not be read (exit 1)"],
    ["win32", "refused", "Windows does not show its start time"],
    ["darwin", { status: null, error: Object.assign(new Error("spawn /bin/ps ENOENT"), { code: "ENOENT" }) }, "its start time could not be read (ENOENT)"],
    ["darwin", "no date", "its start time could not be read (no date)"]
  ]) {
    const { outcome, commands, signals } = await stopMarked({ savedAt: SAVED_AT }, platform, lookup);
    assert.equal(
      outcome.error.message,
      `PID 1234 was not stopped, because the plugin could not check that it still belongs to the job: ${reason}.`
    );
    assert.equal(outcome.error.orphans, undefined);
    assert.deepEqual([commands.length, signals], [1, []]);
  }
});

test("the start time lookup gets only the time to the deadline, and none starts after it", async () => {
  for (const [platform, start] of [["win32", fileTime(SAVED_AT)], ["darwin", "Thu Dec 24 10:00:00 2026"]]) {
    const inTime = await stopMarked({ savedAt: SAVED_AT }, platform, start, { deadline: Date.now() + 1500 });
    const { timeoutMs } = inTime.commands[0].options;
    assert.ok(timeoutMs > 0 && timeoutMs <= 1500, `${timeoutMs} ms`);

    const late = await stopMarked({ savedAt: SAVED_AT }, platform, start, { deadline: Date.now() - 1 });
    assert.match(late.outcome.error.message, /^PID 1234 was not stopped, .*: no time was left\.$/);
    assert.deepEqual([late.commands, late.signals], [[], []]);
  }
});

test("the real lookup tells a process from one that had its pid before", async (t) => {
  // A ps in a folder of the PATH must not run.
  const binDir = makeTempDir();
  fs.writeFileSync(path.join(binDir, "ps"), "#!/bin/sh\necho 'Thu Jan  1 00:00:00 2099'\n", { mode: 0o755 });
  const previousPath = process.env.PATH;
  process.env.PATH = `${binDir}${path.delimiter}${previousPath}`;
  t.after(() => {
    process.env.PATH = previousPath;
  });
  // The macOS way runs /bin/ps, which Linux has too.
  for (const platform of new Set([process.platform, isWindows ? "win32" : "darwin"])) {
    const { child, exited, firstLine } = startNode("console.log('ready'); setInterval(() => {}, 1000);", { detached: !isWindows });
    try {
      await firstLine;
      const now = Date.now();
      const options = { platform, deadline: now + 30000 };

      assert.deepEqual(await terminateProcessTree(child.pid, { ...options, mark: { savedAt: now - 60000 } }), REUSED, platform);
      assert.ok(isAlive(child.pid), platform);
      assert.equal((await terminateProcessTree(child.pid, { ...options, mark: { savedAt: now } })).delivered, true, platform);
      await exited;
    } finally {
      child.kill("SIGKILL");
    }
  }
});

test("the real lookup reads the start of a system process, which Windows refuses at first", { skip: !isWindows }, async () => {
  // Pid 4 is the System process, which is always there.
  const outcome = await terminateProcessTree(4, {
    mark: { savedAt: 1 },
    deadline: Date.now() + 30000,
    runCommandImpl(command, args, options) {
      assert.notEqual(command, "taskkill");
      return runCommandAsync(command, args, options);
    }
  });
  assert.deepEqual(outcome, REUSED);
});

test("a Linux start time is read past a program name with spaces and brackets, and another one is refused", { skip: process.platform !== "linux" }, async () => {
  const { child, exited, firstLine } = startNode("process.title = 'a) b (c'; console.log('ready'); setInterval(() => {}, 1000);");
  try {
    const before = markProcess(child.pid);
    await firstLine;
    const mark = markProcess(child.pid);
    assert.match(mark.start, /^[0-9a-f-]{36} \d+$/);
    assert.equal(mark.start, before.start);

    assert.deepEqual(await terminateProcessTree(child.pid, { mark: { ...mark, start: `${mark.start}1` } }), REUSED);
    assert.ok(isAlive(child.pid));
    await terminateProcessTree(child.pid, { mark });
    assert.equal((await exited).signal, "SIGTERM");
  } finally {
    child.kill("SIGKILL");
  }
});

test("a held child's pipe is gone when the child ends, also while its companion lives", { skip: !isWindows }, async () => {
  const pipeThere = (name) => fs.readdirSync("\\\\.\\pipe\\").includes(name);
  const { child, exited, firstLine } = startNode("console.log('ready'); setInterval(() => {}, 1000);");
  try {
    holdChild(child);
    const mark = markProcess(child.pid);
    assert.ok(mark.savedAt > 0 && pipeThere(mark.pipe));
    await firstLine;
    const commands = [];

    // With the pipe there, no start time is looked up.
    await terminateProcessTree(child.pid, {
      mark,
      runCommandImpl: (command, args, options) => {
        commands.push(command);
        return runCommandAsync(command, args, options);
      }
    });

    assert.deepEqual(commands, ["taskkill"]);
    await exited;
    await waitFor(() => !pipeThere(mark.pipe));
  } finally {
    child.kill("SIGKILL");
  }
});

test("a process's own mark ends with it, and does not keep it running", async () => {
  const moduleUrl = new URL("../plugins/antigravity/scripts/lib/process.mjs", import.meta.url).href;
  const holder = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", `console.log(JSON.stringify((await import(${JSON.stringify(moduleUrl)})).markSelf()));`],
    { encoding: "utf8", timeout: 30000 }
  );
  assert.equal(holder.status, 0, holder.stderr);
  const mark = JSON.parse(holder.stdout);
  assert.deepEqual(Object.keys(mark), isWindows ? ["pipe"] : ["start", "savedAt"]);
  assert.equal(markSelf(), markSelf());

  const { child, firstLine } = startNode("console.log('ready'); setInterval(() => {}, 1000);");
  try {
    await firstLine;
    // On macOS the two can start in the same second, which ps cannot tell apart.
    if (process.platform !== "darwin") {
      assert.deepEqual(await terminateProcessTree(child.pid, { mark }), REUSED);
    }
    assert.ok(isAlive(child.pid));
    // A pid that no process has gets a mark with no start.
    assert.deepEqual(Object.keys(markProcess(deadPid())), ["savedAt"]);
  } finally {
    child.kill("SIGKILL");
  }
});

test("resolveLauncher uses the name itself on macOS and Linux", () => {
  assert.deepEqual(resolveLauncher("agy", { platform: "linux" }), { command: "agy", args: [], detail: null });
});

test("resolveLauncher finds a Windows .exe on the PATH", () => {
  const root = makeTempDir("antigravity plugin launcher ");
  const emptyDir = makeDir(root, "empty dir");
  const exeDir = makeDir(root, "Program Files");
  writeFile(path.join(exeDir, "agy.exe"));

  for (const name of ["agy", "agy.exe"]) {
    const launcher = resolveLauncher(name, {
      platform: "win32",
      env: { PATH: `${emptyDir};"${exeDir}"` }
    });

    assert.deepEqual(launcher, { command: path.join(exeDir, "agy.exe"), args: [], detail: null });
  }
});

test("resolveLauncher runs an npm global-package shim with node", () => {
  const root = makeTempDir("antigravity plugin launcher ");
  const shimDir = makeDir(root, "npm global");
  const loader = path.join(shimDir, "node_modules", "@example", "agy", "npm-loader.js");
  writeFile(path.join(shimDir, "agy.cmd"), NPM_SHIM);
  writeFile(loader);

  const launcher = resolveLauncher("agy", {
    platform: "win32",
    env: { Path: shimDir },
    execPath: "C:\\Program Files\\nodejs\\node.exe"
  });

  assert.deepEqual(launcher, { command: "C:\\Program Files\\nodejs\\node.exe", args: [loader], detail: null });
});

test("resolveLauncher runs npm.cmd from the Node install through npm-cli.js", () => {
  const root = makeTempDir("antigravity plugin launcher ");
  const nodeDir = makeDir(root, "node js");
  const npmCli = path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js");
  writeFile(path.join(nodeDir, "npm.cmd"), ":: Created by npm, please don't edit manually.\r\n");
  writeFile(npmCli);

  const launcher = resolveLauncher("npm", { platform: "win32", env: { PATH: nodeDir }, execPath: "node.exe" });

  assert.deepEqual(launcher, { command: "node.exe", args: [npmCli], detail: null });
});

test("resolveLauncher resolves an explicit .cmd path in its own folder", () => {
  const root = makeTempDir("antigravity plugin launcher ");
  const nodeDir = makeDir(root, "node js");
  const npmCli = path.join(nodeDir, "node_modules", "npm", "bin", "npm-cli.js");
  const npmCmd = path.join(nodeDir, "npm.cmd");
  writeFile(npmCmd, ":: Created by npm, please don't edit manually.\r\n");
  writeFile(npmCli);
  writeFile(path.join(nodeDir, "npm.exe"));

  const launcher = resolveLauncher(npmCmd, { platform: "win32", env: { PATH: "" }, execPath: "node.exe" });

  assert.deepEqual(launcher, { command: "node.exe", args: [npmCli], detail: null });

  fs.rmSync(npmCmd);
  const missing = resolveLauncher(npmCmd, { platform: "win32", env: { PATH: "" }, execPath: "node.exe" });
  assert.deepEqual(missing, { command: null, args: [], detail: "not found" });
});

test("resolveLauncher refuses an unknown .cmd file and a missing command", () => {
  const root = makeTempDir("antigravity plugin launcher ");
  const dir = makeDir(root, "other tools");
  writeFile(path.join(dir, "agy.cmd"), "@echo off\r\nnode \"%~dp0agy\" %*\r\n");

  const unknown = resolveLauncher("agy", { platform: "win32", env: { PATH: dir } });
  const missing = resolveLauncher("gh", { platform: "win32", env: { PATH: dir } });

  assert.equal(unknown.command, null);
  assert.match(unknown.detail, /not an npm shim, and it cannot start without a shell/);
  assert.deepEqual(missing, { command: null, args: [], detail: "not found" });
});

test("binaryAvailable starts a resolved npm shim without a shell", () => {
  const root = makeTempDir("antigravity plugin launcher ");
  const shimDir = makeDir(root, "npm & global");
  writeFile(path.join(shimDir, "agy.cmd"), NPM_SHIM);
  writeFile(
    path.join(shimDir, "node_modules", "@example", "agy", "npm-loader.js"),
    "console.log('Example CLI ' + process.argv.slice(2).join(' '));\n"
  );

  const result = binaryAvailable("agy", ["--version", "a&b"], { platform: "win32", env: envWithPath(shimDir) });

  assert.deepEqual(result, { available: true, detail: "Example CLI --version a&b" });
});

test("resolveLauncher keeps a Windows program path as given", () => {
  const programPath = "C:\\Program Files\\nodejs\\node.exe";

  assert.deepEqual(resolveLauncher(programPath, { platform: "win32", env: { PATH: "" } }), {
    command: programPath,
    args: [],
    detail: null
  });
});

test("binaryAvailable accepts the path of the running node", () => {
  const result = binaryAvailable(process.execPath);

  assert.equal(result.available, true, result.detail);
  assert.equal(result.detail, process.version);
});

test("binaryAvailable finds npm with no shell", () => {
  const result = binaryAvailable("npm");

  assert.equal(result.available, true, result.detail);
  assert.match(result.detail, /^\d+\.\d+\.\d+/);
});

test("on Windows, resolveLauncher finds the agy.cmd wrapper, and the resolved command answers --version with no shell", { skip: !isWindows }, () => {
  const binDir = makeTempDir("antigravity plugin launcher ");
  installFakeAgy(binDir);
  const env = buildEnv(binDir);

  const launcher = resolveLauncher("agy", { env });
  assert.deepEqual(launcher, { command: process.execPath, args: [path.join(binDir, "agy")], detail: null });

  const result = runCommand(launcher.command, [...launcher.args, "--version"], { env });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), FAKE_AGY_VERSION);
});

test("runCommandStreaming hands over every stdout byte in order and passes arguments with no shell", async () => {
  const chunks = [];
  const args = ["a b", "x&y", "$HOME", "%PATH%", "say \"hi\""];
  const source = `
const bytes = Buffer.alloc(3 * 1024 * 1024);
for (let index = 0; index < bytes.length; index += 1) bytes[index] = index % 251;
process.stdout.write(JSON.stringify(process.argv.slice(1)) + "\\n");
process.stdout.write(bytes);`;

  const result = await runCommandStreaming(process.execPath, ["-e", source, ...args], {
    shell: true,
    onStdout: (chunk) => chunks.push(chunk)
  });

  assert.deepEqual([result.status, result.signal, result.stderr, result.error], [0, null, "", null]);
  const output = Buffer.concat(chunks);
  const headEnd = output.indexOf(0x0a);
  assert.deepEqual(JSON.parse(output.toString("utf8", 0, headEnd)), args);
  const body = output.subarray(headEnd + 1);
  assert.equal(body.length, 3 * 1024 * 1024);
  assert.ok(body.every((byte, index) => byte === index % 251));
});

test("runCommandStreaming reports a non-zero exit with its stderr, and a missing program as an error", async () => {
  const failed = await runCommandStreaming(process.execPath, ["-e", "process.stderr.write('boom é'); process.exit(3)"], { onStdout() {} });
  assert.deepEqual([failed.status, failed.stderr, failed.error], [3, "boom é", null]);

  const missing = await runCommandStreaming("antigravity-plugin-missing-command", [], { onStdout() {} });
  assert.equal(missing.status, null);
  assert.equal(missing.error?.code, "ENOENT");
});

test("runCommandStreaming stops a child that ignores SIGTERM when onStdout throws, and gives that error", async () => {
  const failure = new Error("disk full");
  let pid = null;
  let calls = 0;

  const result = await runCommandStreaming(
    process.execPath,
    ["-e", "process.on('SIGTERM', () => {}); console.log(process.pid); setInterval(() => console.log('more'), 5)"],
    {
      onStdout(chunk) {
        calls += 1;
        pid = parseInt(chunk.toString(), 10);
        throw failure;
      }
    }
  );

  assert.equal(result.error, failure);
  assert.equal(calls, 1);
  assert.ok(pid > 0);
  assert.equal(isAlive(pid), false, "the child was still running when the call settled");
});

test("runCommandStreaming settles after onStdout throws while a grandchild holds stderr open", async () => {
  const source = `
const { spawn } = require("node:child_process");
const grandchild = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"], { stdio: ["ignore", "ignore", "inherit"], detached: true, windowsHide: true });
console.log(grandchild.pid);
setInterval(() => {}, 1000);`;
  let grandchildPid = null;
  const started = Date.now();
  try {
    const result = await runCommandStreaming(process.execPath, ["-e", source], {
      onStdout(chunk) {
        grandchildPid = parseInt(chunk.toString(), 10);
        throw new Error("disk full");
      }
    });

    assert.match(result.error.message, /disk full/);
    assert.equal(isAlive(grandchildPid), true, "the grandchild ended, so the test proves nothing");
    assert.ok(Date.now() - started < 15000, `${Date.now() - started} ms`);
  } finally {
    if (grandchildPid) {
      process.kill(grandchildPid, "SIGKILL");
    }
  }
});

test("on Windows, a git.exe or taskkill.exe in the working folder never runs in place of the real one", { skip: !isWindows }, () => {
  const workspace = makeTempDir("antigravity plugin lookup ");
  for (const name of ["git.exe", "taskkill.exe"]) {
    fs.copyFileSync(path.join(process.env.SystemRoot, "System32", "hostname.exe"), path.join(workspace, name));
  }
  const moduleUrl = new URL("../plugins/antigravity/scripts/lib/process.mjs", import.meta.url).href;
  const source = `
const { runCommand, runCommandAsync, runCommandStreaming } = await import(${JSON.stringify(moduleUrl)});
const cwd = process.cwd();
let streamed = "";
await runCommandStreaming("git", ["--version"], { cwd, onStdout: (chunk) => { streamed += chunk; } });
console.log(JSON.stringify([
  runCommand("git", ["--version"], { cwd }).stdout,
  streamed,
  (await runCommandAsync("taskkill", ["/?"], { cwd })).stdout
]));`;
  // Claude Code sets this variable for its own shells, so the test must start without it.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => name.toLowerCase() !== "nodefaultcurrentdirectoryinexepath")
  );

  const result = runCommand(process.execPath, ["--input-type=module", "-e", source], { cwd: workspace, env });
  assert.equal(result.status, 0, result.stderr);
  const [git, streamed, taskkill] = JSON.parse(result.stdout);
  assert.match(git, /^git version /);
  assert.match(streamed, /^git version /);
  assert.match(taskkill, /TASKKILL/);
});

test("terminateProcessTree on Windows knows an ended process in any system language", async () => {
  const answer = (stderr) => (command, args) => ({ command, args, status: 128, signal: null, stdout: "", stderr, error: null });
  const run = answer('FEHLER: Der Prozess "1234" wurde nicht gefunden.');
  const gone = () => {
    throw Object.assign(new Error("no such process"), { code: "ESRCH" });
  };

  const outcome = await terminateProcessTree(1234, { platform: "win32", runCommandImpl: run, killImpl: gone });

  assert.equal(outcome.delivered, false);
  await assert.rejects(
    terminateProcessTree(1234, { platform: "win32", runCommandImpl: run, killImpl: () => true }),
    /taskkill .*exit=128/
  );
  // The root has exited, but the output does not show that nothing else was left.
  for (const text of ["", "FEHLER: Prozess 5678 (Kind von 1234) konnte nicht beendet werden."]) {
    await assert.rejects(
      terminateProcessTree(1234, { platform: "win32", runCommandImpl: answer(text), killImpl: gone }),
      /taskkill .*exit=128/
    );
  }
});
