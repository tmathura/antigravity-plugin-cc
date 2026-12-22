// Not in upstream codex-plugin-cc or copilot-plugin-cc: tests the stdin reader of fs.mjs.
import fs from "node:fs";
import process from "node:process";
import test from "node:test";
import tty from "node:tty";
import assert from "node:assert/strict";

import { readStdinIfPiped, readStdinSync } from "../plugins/antigravity/scripts/lib/fs.mjs";

function mockStdin(t, steps) {
  const queue = [...steps];
  t.mock.method(fs, "readSync", (fd, buffer) => {
    assert.equal(fd, 0);
    const step = queue.shift();
    if (typeof step === "string") {
      throw Object.assign(new Error(step), { code: step });
    }
    return step.copy(buffer);
  });
  return queue;
}

test("readStdinSync waits after EAGAIN and returns all the input", (t) => {
  const text = Buffer.from("first é second");
  // The cut is inside the two bytes of "é".
  const queue = mockStdin(t, ["EAGAIN", text.subarray(0, 7), "EAGAIN", "EAGAIN", text.subarray(7), Buffer.alloc(0)]);

  assert.equal(readStdinSync(), "first é second");
  assert.equal(queue.length, 0);
});

test("readStdinSync takes the Windows EOF error as the end, and throws any other error", (t) => {
  mockStdin(t, [Buffer.from("text"), "EOF", Buffer.from("lost"), "EIO"]);

  assert.equal(readStdinSync(), "text");
  assert.throws(() => readStdinSync(), { code: "EIO" });
});

for (const terminal of [true, false]) {
  test(`readStdinIfPiped ${terminal ? "reads nothing from a terminal" : "reads a pipe"} and never opens process.stdin`, (t) => {
    t.mock.method(tty, "isatty", () => terminal);
    t.mock.getter(process, "stdin", () => {
      throw new Error("process.stdin was opened");
    });
    const queue = mockStdin(t, ["EAGAIN", Buffer.from("piped"), Buffer.alloc(0)]);

    assert.equal(readStdinIfPiped(), terminal ? "" : "piped");
    assert.equal(queue.length, terminal ? 3 : 0);
  });
}
