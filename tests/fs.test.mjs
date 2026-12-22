// Not in upstream codex-plugin-cc or copilot-plugin-cc: tests the stdin reader of fs.mjs.
import fs from "node:fs";
import process from "node:process";
import test from "node:test";
import tty from "node:tty";
import assert from "node:assert/strict";

import { readStdinIfPiped, readStdinSync, replaceCutApiKey } from "../plugins/antigravity/scripts/lib/fs.mjs";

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

test("a part of the API key at the end of a text is replaced from four characters on", () => {
  const before = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "AIza-marker";
  try {
    assert.equal(replaceCutApiKey("a AIza-marker b AIza-m"), "a [GEMINI_API_KEY] b [GEMINI_API_KEY]");
    assert.equal(replaceCutApiKey("a AIza"), "a [GEMINI_API_KEY]");
    assert.equal(replaceCutApiKey("a AIz"), "a AIz");
    process.env.GEMINI_API_KEY = 'AIza"\\x';
    assert.equal(replaceCutApiKey(JSON.stringify({ text: process.env.GEMINI_API_KEY })), '{"text":"[GEMINI_API_KEY]"}');
    assert.equal(replaceCutApiKey('{"text":"AIza\\"\\'), '{"text":"[GEMINI_API_KEY]');
    // The same key with other JSON escapes, whole and cut inside an escape.
    assert.equal(replaceCutApiKey(String.raw`{"text":"\u0041\u0049z\u0061\u0022\u005Cx"}`), '{"text":"[GEMINI_API_KEY]"}');
    assert.equal(replaceCutApiKey(String.raw`{"text":"\u0041Iza\u00`), '{"text":"[GEMINI_API_KEY]');
    process.env.GEMINI_API_KEY = "a/b.c-d$";
    assert.equal(replaceCutApiKey(String.raw`a\/b.c-d$ a/bXc-d$ a/b.`), "[GEMINI_API_KEY] a/bXc-d$ [GEMINI_API_KEY]");
  } finally {
    if (before === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = before;
    }
  }
});
