import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const ROOT = new URL("../", import.meta.url);
const COMMON = new URL(".claude/skills/workflow-common/", ROOT);
const read = (path) => readFileSync(new URL(path, COMMON), "utf8").replace(/\r\n/g, "\n");
const section = read("REFERENCE.md").split("\n## Reviewers\n")[1].split("\n## ")[0];
const online = section.indexOf("**Online reviewers**");

// The file of every data row. A row with a wrong or empty cell fails; it is not skipped.
function files(text) {
  return text
    .split("\n")
    .filter((line) => line.startsWith("|") && !/^\| (Reviewer|---) /.test(line))
    .map((line) => {
      const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
      const file = cells[2]?.match(/^`(reviewers\/[\w-]+\.md)`$/)?.[1];
      assert.ok(file && cells.length === 4 && cells.every(Boolean), `not a full reviewer row: ${line}`);
      return file;
    });
}

function sections(kind) {
  const [, list] = section.match(new RegExp(`^- ${kind}: ([^.]+)\\.$`, "m"));
  return list.split(";").map((name) => name.replace(/\s+/g, " ").trim());
}

test("each reviewer file has exactly one row in the Reviewers tables, and each row has its file", () => {
  assert.ok(online > 0);
  const onDisk = readdirSync(new URL("reviewers/", COMMON)).map((name) => `reviewers/${name}`);
  assert.deepEqual(files(section).sort(), onDisk.sort());
});

test("each reviewer file has the fixed sections in order, each with text, and names only paths that exist", () => {
  for (const [kind, rows] of [
    ["Local", files(section.slice(0, online))],
    ["Online", files(section.slice(online))]
  ]) {
    assert.ok(rows.length > 0, kind);
    for (const file of rows) {
      const text = read(file);
      const parts = text.split(/^## /m).slice(1);
      assert.deepEqual(parts.map((part) => part.split("\n")[0]), sections(kind), file);
      for (const part of parts) {
        assert.ok(part.split("\n").slice(1).join("").trim(), `${file}: empty section ${part.split("\n")[0]}`);
      }
      // A path from the repo root, or the bare name of a file in workflow-common.
      for (const [, path] of text.matchAll(/`((?:\.claude|\.specify|docs|tests|scripts|plugins)\/[^`]+)`/g)) {
        assert.ok(existsSync(new URL(path, ROOT)), `${file}: missing ${path}`);
      }
      for (const [, name] of text.matchAll(/`([A-Z-]+\.md)`/g)) {
        assert.ok(existsSync(new URL(name, COMMON)), `${file}: missing ${name}`);
      }
    }
  }
});
