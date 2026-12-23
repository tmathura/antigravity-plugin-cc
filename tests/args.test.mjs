// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: not in upstream;
// renamed for the antigravity plugin.
import test from "node:test";
import assert from "node:assert/strict";

import { cutRawText, parseArgs, splitRawArgumentString, splitRawArguments } from "../plugins/antigravity/scripts/lib/args.mjs";

const config = { valueOptions: ["option"], booleanOptions: ["flag"], aliasMap: { x: "option" } };

test("a long option value keeps every equals sign after the first", () => {
  assert.deepEqual(parseArgs(["--option=a=b"], config).options, { option: "a=b" });
  assert.deepEqual(parseArgs(["--option=refs/x=y=="], config).options, { option: "refs/x=y==" });
});

test("a long option written with an empty inline value gives an empty string", () => {
  assert.deepEqual(parseArgs(["--option="], config).options, { option: "" });
});

test("flags, separate values, short aliases and -- keep their behaviour", () => {
  assert.deepEqual(parseArgs(["--flag"], config).options, { flag: true });
  assert.deepEqual(parseArgs(["--flag=false"], config).options, { flag: false });
  assert.deepEqual(parseArgs(["--flag=true"], config).options, { flag: true });
  assert.deepEqual(parseArgs(["--option", "a=b"], config).options, { option: "a=b" });
  assert.deepEqual(parseArgs(["-x", "value"], config).options, { option: "value" });
  assert.deepEqual(parseArgs(["--", "--option=a", "-x"], config), { options: {}, positionals: ["--option=a", "-x"] });
  assert.deepEqual(parseArgs(["--other=a=b", "word"], config), { options: {}, positionals: ["--other=a=b", "word"] });
  assert.throws(() => parseArgs(["--option"], config), /Missing value for --option/);
});

for (const [name, raw, expected] of [
  ["a Windows path", String.raw`--cwd C:\Users\me\repo --json`, ["--cwd", String.raw`C:\Users\me\repo`, "--json"]],
  ["an apostrophe inside a word", "fix the user's login --background", ["fix", "the", "user's", "login", "--background"]],
  ["an empty value in quotes", '--model "" --json', ["--model", "", "--json"]],
  ["quoted text with spaces", `focus "on the login" 'and logout'`, ["focus", "on the login", "and logout"]],
  ["a quoted value after an equals sign", String.raw`--cwd="C:\my repo" --json`, [String.raw`--cwd=C:\my repo`, "--json"]],
  ["a quoted path that ends in a backslash", '--cwd "C:\\my repo\\" --json', ["--cwd", "C:\\my repo\\", "--json"]],
  ["an escaped quote", String.raw`say \"hi\" "a \"b\" c"`, ["say", '"hi"', 'a "b" c']],
  ["a quote that never closes", "'tis broken --background", ["'tis", "broken", "--background"]]
]) {
  test(`the raw text of a command keeps ${name}`, () => {
    assert.deepEqual(splitRawArgumentString(raw), expected);
  });
}

test("text cut out of a raw command keeps its quotes and line breaks, without the options between", () => {
  const raw = `--wait say "a  b"\n\n  it's --model x\n\nhere\n\n--json\nend`;
  const tokens = splitRawArguments(raw);
  assert.equal(cutRawText(raw, tokens, [1, 2, 3, 6, 8]), `say "a  b"\n\n  it's  \n\nhere\n\n\nend`);
  assert.equal(cutRawText(raw, tokens, []), "");
});
