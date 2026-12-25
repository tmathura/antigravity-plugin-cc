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

test("the rule texts agree on a rate-limited CodeRabbit", () => {
  const flat = (text) => text.replace(/\s+/g, " ");
  const wait = (file) => flat(read(file).split("\n## Wait and try again\n")[1].split("\n## ")[0]);
  const rabbit = wait("reviewers/coderabbit.md");
  const loop = flat(read("PR-REVIEW-LOOP.md"));
  const auto = flat(read("../workflow-auto/SKILL.md"));
  const row = section.split("\n").find((line) => line.startsWith("| CodeRabbit |"));
  for (const [text, part] of [
    [rabbit, "check-runs?check_name=CodeRabbit"],
    [rabbit, "Limited, and Copilot (GitHub) is available for this head:** skip CodeRabbit for this head"],
    [rabbit, "Give `--no-coderabbit` to each poll for this head"],
    [rabbit, "Copilot (GitHub) is not available for this head:** no online reviewer has read the head, so CodeRabbit is not skipped"],
    [rabbit, "it is a timeout, also when the check run is still limited"],
    [flat(read("reviewers/coderabbit.md")), "`CodeRabbit: not available (rate limited)`"],
    [wait("reviewers/copilot-github.md"), 'first do "Wait and try again" in `reviewers/coderabbit.md`'],
    [loop, 'First read "Wait and try again" in the file of each one'],
    [loop, 'first read "Wait and try again" in the file of each pending reviewer'],
    [loop, 'Each time a reviewer becomes not available, read "Wait and try again" again'],
    [loop, "If that poll times out too, read the section again first. Only for a reviewer that really timed out, ask"],
    [flat(read("../workflow-manual/pr-and-merge.md")), "The check `CodeRabbit` can show `skipping` when the PR body names CodeRabbit as not available"],
    [loop, "a poll that waited for it exits 0, or exits 1 and does not name it as pending"],
    [row, "goes on without it, and the PR says so, as long as Copilot (GitHub) is available for the head"],
    [auto, "Only a reviewer that really timed out is triggered again"],
    [auto, "neither the skip nor the wait counts toward the poll timeouts"]
  ]) {
    assert.ok(text.includes(part), `missing: ${part}`);
  }
});
