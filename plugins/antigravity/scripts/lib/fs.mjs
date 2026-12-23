// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: temp folder prefix renamed
// for the antigravity plugin; readStdinIfPiped checks for a terminal without opening process.stdin, and
// stdin reads retry EAGAIN; adds the file for text that must not pass through a shell; adds the helpers that replace the value of GEMINI_API_KEY in a text.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tty from "node:tty";

export function ensureAbsolutePath(cwd, maybePath) {
  return path.isAbsolute(maybePath) ? maybePath : path.resolve(cwd, maybePath);
}

export function createTempDir(prefix = "antigravity-plugin-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

const TEXT_DIR_PREFIX = "antigravity-text-";

// The real path, because Claude Code asks for permission to write to a Windows short path (NAME~1).
export function createTextFilePath() {
  return path.join(fs.realpathSync.native(createTempDir(TEXT_DIR_PREFIX)), "text.txt");
}

// Removes the file only when createTextFilePath gave its path. Any other file belongs to the user.
export function takeTextFile(filePath) {
  const text = fs.readFileSync(filePath, "utf8");
  try {
    const realPath = fs.realpathSync.native(filePath);
    const dir = path.dirname(realPath);
    if (path.basename(dir).startsWith(TEXT_DIR_PREFIX) && path.dirname(dir) === fs.realpathSync.native(os.tmpdir())) {
      fs.rmSync(realPath);
      fs.rmdirSync(dir);
    }
  } catch {
    // The text is read. A file that stays in the temp folder must not fail the run.
  }
  return text;
}

export function readJsonFile(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

export function writeJsonFile(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function safeReadFile(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "";
}

export const API_KEY_MARK = "[GEMINI_API_KEY]";

export function readApiKey(env = process.env) {
  return env.GEMINI_API_KEY?.trim() ?? "";
}

export function holdsApiKey(text) {
  const key = readApiKey();
  return key !== "" && String(text).includes(key);
}

// One pattern for each character of the key: as it is, or with an escape that a line of JSON can hold.
function keyPatterns() {
  return readApiKey().split("").map((unit) => {
    const code = unit.charCodeAt(0).toString(16).padStart(4, "0").replace(/[a-f]/g, (digit) => `[${digit}${digit.toUpperCase()}]`);
    const plain = [JSON.stringify(unit).slice(1, -1), `\\${unit}`, unit].map((form) => form.replace(/[\\^$.*+?()[\]{}|/-]/g, "\\$&"));
    return `(?:\\\\u${code}|${plain.join("|")})`;
  });
}

export function replaceApiKey(text) {
  const patterns = keyPatterns();
  return patterns.length === 0 ? text : String(text).replace(new RegExp(patterns.join(""), "g"), () => API_KEY_MARK);
}

// For output that can end inside the key, because its program was stopped. A part of up to 3 characters
// gives nothing away and can be plain text.
export function replaceCutApiKey(text) {
  const clean = replaceApiKey(text);
  const patterns = keyPatterns();
  for (let length = patterns.length - 1; length > 3; length -= 1) {
    // The text can also end inside an escape.
    const part = new RegExp(`${patterns.slice(0, length).join("")}(?:\\\\(?:u[0-9a-fA-F]{0,3})?)?$`);
    if (part.test(clean)) {
      return clean.replace(part, () => API_KEY_MARK);
    }
  }
  return clean;
}

// Property names too: JSON.stringify writes them to a file as it writes the values.
export function replaceApiKeyDeep(value) {
  if (typeof value === "string") {
    return replaceApiKey(value);
  }
  if (Array.isArray(value)) {
    return value.map(replaceApiKeyDeep);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([name, entry]) => [replaceApiKey(name), replaceApiKeyDeep(entry)]));
  }
  return value;
}

export function isProbablyText(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  for (const value of sample) {
    if (value === 0) {
      return false;
    }
  }
  return true;
}

// A pipe from a Node parent can be non-blocking, also on macOS when process.stdin was never opened, so
// a read before the parent has written everything fails with EAGAIN. Such a read waits and retries.
export function readStdinSync() {
  const chunks = [];
  const buffer = Buffer.alloc(64 * 1024);
  for (;;) {
    let bytes;
    try {
      bytes = fs.readSync(0, buffer, 0, buffer.length, null);
    } catch (error) {
      if (error?.code === "EAGAIN") {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
        continue;
      }
      // Windows reports the end of a pipe as an error.
      if (error?.code === "EOF") {
        break;
      }
      throw error;
    }
    if (bytes === 0) {
      break;
    }
    chunks.push(Buffer.from(buffer.subarray(0, bytes)));
  }
  return Buffer.concat(chunks).toString("utf8");
}

// Opening process.stdin would make the pipe non-blocking too.
export function readStdinIfPiped() {
  if (tty.isatty(0)) {
    return "";
  }
  return readStdinSync();
}
