// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: renamed for the
// antigravity plugin; adds check-mode tests for each checked field, and tests for bad arguments and
// broken manifests.
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

import { makeTempDir, run } from "./helpers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = path.join(ROOT, "scripts", "bump-version.mjs");

const PACKAGE = "package.json";
const LOCK = "package-lock.json";
const PLUGIN = path.join("plugins", "antigravity", ".claude-plugin", "plugin.json");
const MARKETPLACE = path.join(".claude-plugin", "marketplace.json");
const FILES = [PACKAGE, LOCK, PLUGIN, MARKETPLACE];

function writeJson(filePath, json) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(json, null, 2)}\n`);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function makeVersionFixture() {
  const root = makeTempDir();

  writeJson(path.join(root, PACKAGE), {
    name: "antigravity-plugin-cc",
    version: "1.0.2"
  });
  writeJson(path.join(root, LOCK), {
    name: "antigravity-plugin-cc",
    version: "1.0.2",
    lockfileVersion: 3,
    packages: {
      "": {
        name: "antigravity-plugin-cc",
        version: "1.0.2"
      }
    }
  });
  writeJson(path.join(root, PLUGIN), {
    name: "antigravity",
    version: "1.0.2"
  });
  writeJson(path.join(root, MARKETPLACE), {
    metadata: {
      version: "1.0.2"
    },
    plugins: [
      {
        name: "antigravity",
        version: "1.0.2"
      }
    ]
  });

  return root;
}

function editJson(root, file, change) {
  const json = readJson(path.join(root, file));
  change(json);
  writeJson(path.join(root, file), json);
}

// Missing files read as null, so a snapshot of a fixture with one file removed still compares.
function snapshot(root) {
  return FILES.map((file) => {
    const filePath = path.join(root, file);
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
  });
}

function runScript(root, ...args) {
  return run("node", [SCRIPT, "--root", root, ...args], { cwd: ROOT });
}

test("bump-version updates every release manifest", () => {
  const root = makeVersionFixture();

  const result = runScript(root, "1.2.3");

  assert.equal(result.status, 0, result.stderr);
  assert.equal(readJson(path.join(root, PACKAGE)).version, "1.2.3");
  assert.equal(readJson(path.join(root, LOCK)).version, "1.2.3");
  assert.equal(readJson(path.join(root, LOCK)).packages[""].version, "1.2.3");
  assert.equal(readJson(path.join(root, PLUGIN)).version, "1.2.3");
  assert.equal(readJson(path.join(root, MARKETPLACE)).metadata.version, "1.2.3");
  assert.equal(readJson(path.join(root, MARKETPLACE)).plugins[0].version, "1.2.3");
});

test("bump-version check mode reports stale metadata", () => {
  const root = makeVersionFixture();
  writeJson(path.join(root, PACKAGE), {
    name: "antigravity-plugin-cc",
    version: "1.0.3"
  });

  const result = runScript(root, "--check");

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/antigravity\/\.claude-plugin\/plugin\.json version/);
  assert.match(result.stderr, /\.claude-plugin\/marketplace\.json metadata\.version/);
});

test("bump-version check mode fails when only the plugin manifest differs", () => {
  const root = makeVersionFixture();
  writeJson(path.join(root, PLUGIN), {
    name: "antigravity",
    version: "1.0.3"
  });

  const result = runScript(root, "--check");

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /plugins\/antigravity\/\.claude-plugin\/plugin\.json version: expected 1\.0\.2, found 1\.0\.3/);
  assert.doesNotMatch(result.stderr, /marketplace\.json/);
});

test("bump-version check mode passes when every manifest matches", () => {
  const root = makeVersionFixture();

  const result = runScript(root, "--check");

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /All version metadata matches 1\.0\.2\./);
});

test("bump-version check mode passes against the given version when every manifest matches", () => {
  const root = makeVersionFixture();
  const before = snapshot(root);

  const result = runScript(root, "--check", "1.0.2");

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /All version metadata matches 1\.0\.2\./);
  assert.deepEqual(snapshot(root), before);
});

const CHECKED_FIELDS = [
  { file: PACKAGE, label: "package.json version", set: (json) => { json.version = "9.9.9"; } },
  { file: LOCK, label: "package-lock.json version", set: (json) => { json.version = "9.9.9"; } },
  { file: LOCK, label: "package-lock.json packages[\"\"].version", set: (json) => { json.packages[""].version = "9.9.9"; } },
  { file: PLUGIN, label: "plugins/antigravity/.claude-plugin/plugin.json version", set: (json) => { json.version = "9.9.9"; } },
  { file: MARKETPLACE, label: ".claude-plugin/marketplace.json metadata.version", set: (json) => { json.metadata.version = "9.9.9"; } },
  { file: MARKETPLACE, label: ".claude-plugin/marketplace.json plugins[antigravity].version", set: (json) => { json.plugins[0].version = "9.9.9"; } }
];

for (const field of CHECKED_FIELDS) {
  test(`bump-version check mode names only ${field.label} when it alone differs`, () => {
    const root = makeVersionFixture();
    editJson(root, field.file, field.set);
    const before = snapshot(root);

    const result = runScript(root, "--check", "1.0.2");

    assert.equal(result.status, 1);
    const lines = result.stderr.trim().split("\n").slice(1);
    assert.deepEqual(lines, [`${field.label}: expected 1.0.2, found 9.9.9`]);
    assert.deepEqual(snapshot(root), before);
  });
}

const BAD_ARGUMENTS = [
  { name: "a bump to a version that is not semver", args: ["1.2"], message: /Expected a semver-like version such as 1\.0\.3, got: 1\.2/ },
  { name: "a check against a version that is not semver", args: ["--check", "1.2"], message: /Expected a semver-like version such as 1\.0\.3, got: 1\.2/ },
  { name: "a bump with no version", args: [], message: /Missing version\./ },
  { name: "an unknown option", args: ["--nope", "1.2.3"], message: /Unknown option: --nope/ },
  { name: "a second version", args: ["1.2.3", "1.2.4"], message: /Unexpected extra argument: 1\.2\.4/ },
  { name: "--root with no folder", args: ["1.2.3", "--root"], message: /--root requires a directory\./ }
];

for (const bad of BAD_ARGUMENTS) {
  test(`bump-version refuses ${bad.name} and changes no file`, () => {
    const root = makeVersionFixture();
    const before = snapshot(root);

    const result = runScript(root, ...bad.args);

    assert.equal(result.status, 1);
    assert.match(result.stderr, bad.message);
    assert.deepEqual(snapshot(root), before);
  });
}

const BROKEN_IN_BOTH_MODES = [
  {
    name: "a missing plugin manifest",
    breakIt: (root) => fs.rmSync(path.join(root, PLUGIN)),
    check: /ENOENT/,
    bump: /ENOENT/
  },
  {
    name: "a marketplace that is not valid JSON",
    breakIt: (root) => fs.writeFileSync(path.join(root, MARKETPLACE), "{ not json\n"),
    check: /JSON/,
    bump: /JSON/
  },
  {
    name: "a lockfile with no packages[\"\"]",
    breakIt: (root) => editJson(root, LOCK, (json) => { delete json.packages[""]; }),
    check: /package-lock\.json packages\[""\]\.version: expected 1\.0\.2, found <missing>/,
    bump: /Expected package-lock\.json packages\[""\] to be an object\./
  },
  {
    name: "a lockfile whose packages[\"\"] is an array",
    breakIt: (root) => editJson(root, LOCK, (json) => { json.packages[""] = []; }),
    check: /package-lock\.json packages\[""\]\.version: expected 1\.0\.2, found <missing>/,
    bump: /Expected package-lock\.json packages\[""\] to be an object\./
  },
  {
    name: "a marketplace with no metadata",
    breakIt: (root) => editJson(root, MARKETPLACE, (json) => { delete json.metadata; }),
    check: /\.claude-plugin\/marketplace\.json metadata\.version: expected 1\.0\.2, found <missing>/,
    bump: /Expected \.claude-plugin\/marketplace\.json metadata to be an object\./
  },
  {
    name: "a marketplace whose metadata is an array",
    breakIt: (root) => editJson(root, MARKETPLACE, (json) => { json.metadata = []; }),
    check: /\.claude-plugin\/marketplace\.json metadata\.version: expected 1\.0\.2, found <missing>/,
    bump: /Expected \.claude-plugin\/marketplace\.json metadata to be an object\./
  },
  {
    name: "a marketplace with no antigravity entry",
    breakIt: (root) => editJson(root, MARKETPLACE, (json) => { json.plugins = [{ name: "other", version: "1.0.2" }]; }),
    check: /Expected \.claude-plugin\/marketplace\.json plugins\[antigravity\] to be an object\./,
    bump: /Expected \.claude-plugin\/marketplace\.json plugins\[antigravity\] to be an object\./
  }
];

for (const broken of BROKEN_IN_BOTH_MODES) {
  test(`bump-version check mode fails on ${broken.name}`, () => {
    const root = makeVersionFixture();
    broken.breakIt(root);

    const result = runScript(root, "--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, broken.check);
  });

  test(`bump-version bump mode fails on ${broken.name}`, () => {
    const root = makeVersionFixture();
    broken.breakIt(root);

    const result = runScript(root, "1.2.3");

    assert.equal(result.status, 1);
    assert.match(result.stderr, broken.bump);
  });
}

// Bump mode sets the package.json version, as upstream does, so these fail only in check mode.
const BROKEN_IN_CHECK_MODE = [
  {
    name: "a package.json with no version",
    breakIt: (root) => editJson(root, PACKAGE, (json) => { delete json.version; }),
    message: /package\.json version must be a string\./
  },
  {
    name: "a package.json version that is not a string",
    breakIt: (root) => editJson(root, PACKAGE, (json) => { json.version = 102; }),
    message: /package\.json version must be a string\./
  },
  {
    name: "the version 1.2 in every field",
    breakIt: (root) => {
      editJson(root, PACKAGE, (json) => { json.version = "1.2"; });
      editJson(root, LOCK, (json) => { json.version = "1.2"; json.packages[""].version = "1.2"; });
      editJson(root, PLUGIN, (json) => { json.version = "1.2"; });
      editJson(root, MARKETPLACE, (json) => { json.metadata.version = "1.2"; json.plugins[0].version = "1.2"; });
    },
    message: /Expected a semver-like version such as 1\.0\.3, got: 1\.2/
  },
  {
    name: "a plugin manifest with no version",
    breakIt: (root) => editJson(root, PLUGIN, (json) => { delete json.version; }),
    message: /plugins\/antigravity\/\.claude-plugin\/plugin\.json version: expected 1\.0\.2, found <missing>/
  }
];

for (const broken of BROKEN_IN_CHECK_MODE) {
  test(`bump-version check mode with no version fails on ${broken.name}`, () => {
    const root = makeVersionFixture();
    broken.breakIt(root);

    const result = runScript(root, "--check");

    assert.equal(result.status, 1);
    assert.match(result.stderr, broken.message);
  });
}
