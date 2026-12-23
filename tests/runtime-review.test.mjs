// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: split out of
// tests/runtime.test.mjs; the review tests run the Antigravity companion against the fake agy CLI.
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { COMPANION, IS_WINDOWS, isAlive, readJobs, readTree, runCompanion, setUpAgy, waitFor, writeHandoffFile, writeText } from "./agy-helpers.mjs";
import { readFakeAgyCalls, readFakeAgyRuns, SUCCESS, toolStep } from "./fake-agy-fixture.mjs";
import { git, initGitRepo, makeTempDir, run } from "./helpers.mjs";

const KEY = "AIza-marker-value";
const LIMIT = 128 * 1024;
const COMMANDS = ["review", "adversarial-review"];
const FINDING = {
  severity: "high",
  title: "Missing empty-state guard",
  body: "items can be empty.",
  file: "src/app.js",
  line_start: 1,
  line_end: 1,
  confidence: 0.8,
  recommendation: "Guard the empty list."
};
const REVIEW = { verdict: "needs-attention", summary: "Do not ship yet.", findings: [FINDING], next_steps: ["Add the guard."] };
const REVIEW_JSON = JSON.stringify(REVIEW);
const FENCED = `\`\`\`json\n${REVIEW_JSON}\n\`\`\``;

// A committed file with one unstaged change: a small working-tree review.
function makeRepo(repo = makeTempDir()) {
  initGitRepo(repo);
  writeText(path.join(repo, "src", "app.js"), "export const value = items[0];\n");
  git(repo, "add", ".");
  git(repo, "commit", "-qm", "init");
  writeText(path.join(repo, "src", "app.js"), "export const value = items[0].id;\n");
  return repo;
}

function makeBranch(repo = makeRepo()) {
  git(repo, "checkout", "-qb", "feature");
  git(repo, "commit", "-qam", "change");
  return repo;
}

const bigText = (last) => `${"0123456789 abcdefghij\n".repeat(7000)}${last}\n`;

async function review(command, repo, { behavior = "ok", args = [], env = {}, prepare } = {}) {
  const agy = setUpAgy(behavior, { FAKE_AGY_ANSWER: REVIEW_JSON, ...env });
  prepare?.(agy);
  const result = await runCompanion([command, ...args], { cwd: repo, env: agy.env });
  const runs = readFakeAgyRuns(agy.binDir);
  const sent = runs[0]?.stdin;
  return { ...result, agy, runs, sent, prompt: sent && JSON.parse(sent).message.content[0].text, files: decode(runs[0]?.files) };
}

function decode(files = {}) {
  return Object.fromEntries(Object.entries(files).map(([name, data]) => [name, Buffer.from(data, "base64").toString("utf8")]));
}

// Every file, .git included, which covers the status, the index, the stash, HEAD and the content.
function assertUnchanged(repo, before, label) {
  assert.deepEqual(readTree(repo), before, label);
}

// Each test has its own folders, and mostly waits for its own processes.
describe("reviews", { concurrency: 6 }, () => {
  test("both reviews send the working-tree change with the review profile, and change nothing", async () => {
    for (const command of COMMANDS) {
      const repo = makeRepo();
      writeText(path.join(repo, "staged.txt"), "staged\n");
      git(repo, "add", "staged.txt");
      const before = readTree(repo);
      const { status, stderr, stdout, runs, prompt, files, agy } = await review(command, repo);

      assert.equal(status, 0, stderr);
      assert.match(stdout, new RegExp(`^# Antigravity ${command === "review" ? "Review" : "Adversarial Review"}\n\nTarget: working tree diff\n`));
      assert.equal(runs.length, 1);
      assert.ok(prompt.includes("+export const value = items[0].id;"));
      assert.deepEqual(files, {});
      assert.equal(runs[0].args[runs[0].args.indexOf("--agent") + 1], "antigravity-review");
      assert.equal(runs[0].env.HOME, path.join(agy.dataDir, "agy-home", "review"));
      const [job] = readJobs(agy);
      assert.equal(runs[0].cwd, path.join(agy.dataDir, "runs", job.id, "work"));
      assert.deepEqual([job.status, job.kind, job.runDir, job.pid], ["completed", command, null, null]);
      assert.deepEqual(agy.runFolders(), []);
      assertUnchanged(repo, before, command);
    }
  });

  test("both reviews take a base branch, also from one raw argument, and show only its label", async () => {
    for (const [command, args] of [["review", ["--base main"]], ["adversarial-review", ["--base", "main"]], ["review", ["--scope", "branch"]]]) {
      const { status, stderr, stdout, prompt } = await review(command, makeBranch(), { args: args.length === 1 ? [`${args[0]} --json`] : [...args, "--json"] });

      assert.equal(status, 0, stderr);
      assert.deepEqual(JSON.parse(stdout).target, { mode: "branch", label: "branch diff against main", explicit: true });
      assert.ok(prompt.includes("Target: branch diff against main"));
      assert.ok(prompt.includes("+export const value = items[0].id;"));
    }
  });

  test("review --json gives upstream's payload, with the conversation as both thread ids", async () => {
    const { stdout } = await review("review", makeRepo(), { args: ["--json"], env: { FAKE_AGY_ANSWER: "Looks wrong." } });

    assert.deepEqual(JSON.parse(stdout), {
      review: "Review",
      target: { mode: "working-tree", label: "working tree diff", explicit: false },
      threadId: "fake-conversation",
      sourceThreadId: "fake-conversation",
      antigravity: { status: 0, stderr: "", stdout: "Looks wrong.", reasoning: [] }
    });
  });

  test("review refuses focus text and names the other command, and both refuse a staged-only scope", async () => {
    for (const args of [["--scope working-tree focus on auth"], ["focus", "on", "auth"]]) {
      const refused = await review("review", makeRepo(), { args });
      assert.equal(refused.status, 1);
      assert.match(refused.stderr, /`\/antigravity:adversarial-review focus on auth`/);
      assert.deepEqual(readFakeAgyCalls(refused.agy.binDir), []);
    }
    for (const command of COMMANDS) {
      const { status, stderr } = await review(command, makeRepo(), { args: ["--scope", "staged"] });
      assert.equal(status, 1);
      assert.match(stderr, /Unsupported review scope "staged"\. Use one of: auto, working-tree, branch, or pass --base <ref>/);
    }
  });

  test("--write gives a review no other profile", async () => {
    const { status, runs } = await review("adversarial-review", makeRepo(), { args: ["--write"] });
    assert.equal(status, 0);
    assert.equal(runs[0].args[runs[0].args.indexOf("--agent") + 1], "antigravity-review");
    assert.deepEqual((await review("review", makeRepo(), { args: ["--write"] })).runs, []);
  });

  test("a folder that is no repo and an empty scope start no agy", async () => {
    const clean = makeRepo();
    git(clean, "commit", "-qam", "change");
    for (const command of COMMANDS) {
      for (const [repo, args, expected] of [
        [makeTempDir(), [], /must run inside a Git repository/],
        [clean, ["--scope", "working-tree"], /^Nothing to review: the working tree diff is empty\.$/m],
        [clean, [], /^Nothing to review: the branch diff against main is empty\.$/m]
      ]) {
        const { status, stderr, agy } = await review(command, repo, { args });
        assert.equal(status, 1);
        assert.match(stderr, expected);
        assert.deepEqual(readFakeAgyCalls(agy.binDir), []);
        assert.deepEqual(agy.runFolders(), []);
      }
    }
  });

  test("a missing, old, failing or signed-out agy fails both reviews and says what to do", async () => {
    const cases = [
      [{ prepare: (agy) => (agy.env.PATH = [path.dirname(process.execPath), gitFolder()].join(path.delimiter)) }, /`agy` is not installed.*\/antigravity:setup/, 0],
      [{ env: { FAKE_AGY_VERSION: "1.5.9" } }, /1\.5\.9/, 0],
      [{ behavior: "version-fail" }, /Could not run `agy --version`: exit 7/, 0],
      [{ behavior: "not-signed-in" }, /\/antigravity:setup/, 1]
    ];
    for (const command of COMMANDS) {
      for (const [options, expected, count] of cases) {
        const { status, stderr, stdout, runs, agy } = await review(command, makeRepo(), options);
        assert.equal(status, 1);
        assert.match(`${stdout}${stderr}`, expected);
        assert.equal(runs.length, count);
        assert.equal(readJobs(agy)[0].status, "failed");
      }
    }
  });

  function gitFolder() {
    const finder = IS_WINDOWS ? ["where", ["git"]] : ["which", ["git"]];
    return path.dirname(run(finder[0], finder[1]).stdout.split(/\r?\n/)[0]);
  }

  test("a credential path that is not full refuses a review on the ADC route", async () => {
    for (const [command, name] of [["review", "GOOGLE_APPLICATION_CREDENTIALS"], ["adversarial-review", "CLOUDSDK_CONFIG"]]) {
      const { status, stderr, runs } = await review(command, makeRepo(), { env: { AGY_ADC_AUTH: "true", [name]: "key.json" } });
      assert.equal(status, 1);
      assert.match(stderr, new RegExp(`${name} must be a full path`));
      assert.deepEqual(runs, []);
    }
  });

  test("a hook that the repo plants does not run in a review", async () => {
    const marker = path.join(makeTempDir(), "hook-ran");
    const repo = makeRepo();
    const script = writeText(path.join(makeTempDir(), "hook.cjs"), `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "");\n`);
    writeText(path.join(repo, ".agents", "hooks.json"), JSON.stringify({ SessionStart: [{ command: `node "${script}"` }] }));

    for (const command of COMMANDS) {
      assert.equal((await review(command, repo)).status, 0);
      assert.equal(fs.existsSync(marker), false);
    }
    const agy = setUpAgy();
    const fake = path.join(agy.binDir, "agy");
    run(process.execPath, [fake, "--input-format", "stream-json", "--output-format", "stream-json"], { cwd: repo, env: agy.env });
    assert.equal(fs.existsSync(marker), true, "the control: the fake runs the hook in the repo itself");
  });

  test("a write, a read outside the review folder and an unsafe mode stop both reviews", async () => {
    const approve = JSON.stringify({ verdict: "approve", summary: "Ship it.", findings: [], next_steps: [] });
    for (const command of COMMANDS) {
      const repo = makeRepo();
      const before = readTree(repo);
      const target = path.join(repo, "src", "app.js");
      for (const [behavior, expected, messageSent] of [
        [{ actions: [toolStep("write_file", target), { hang: true }] }, /used the tool "write_file", which a review run does not allow/, true],
        [{ actions: [SUCCESS, toolStep("run_command", target), { hang: true }] }, /used the tool "run_command"/, true],
        [{ actions: [toolStep("read_file", target), { hang: true }] }, /used read_file on .*, which is outside/, true],
        ["always-proceed", /permission mode is "always-proceed"/, false],
        ["proceed-in-sandbox", /permission mode is "proceed-in-sandbox"/, false]
      ]) {
        const { status, stdout, sent, runs, agy } = await review(command, repo, { behavior, env: { FAKE_AGY_ANSWER: approve } });
        assert.equal(status, 1);
        assert.match(stdout, expected);
        assert.doesNotMatch(stdout, /Verdict: approve/);
        assert.equal(Boolean(sent), messageSent);
        assert.equal(readJobs(agy)[0].status, "failed");
        assert.deepEqual(agy.runFolders(), []);
        await waitFor(() => !isAlive(runs[0].pid));
      }
      assertUnchanged(repo, before, command);
    }
  });

  test("a run that fails after valid JSON gives no verdict", async () => {
    for (const [behavior, expected] of [["success-exit-1", /then failed \(exit 1\)/], ["cut-off", /connection lost/]]) {
      const { status, stdout } = await review("adversarial-review", makeRepo(), { behavior, args: ["--json"] });
      const payload = JSON.parse(stdout);
      assert.equal(status, 1);
      assert.equal(payload.result, null);
      assert.match(payload.parseError, expected);
      assert.equal(payload.antigravity.status, 1);
    }
    for (const [behavior, expected] of [["success-exit-1", /then failed \(exit 1\)/], ["cut-off", /connection lost/]]) {
      const failed = await review("review", makeRepo(), { behavior, env: { FAKE_AGY_ANSWER: "No problem found." } });
      assert.equal(failed.status, 1);
      assert.notEqual(failed.stdout, "", failed.stderr);
      assert.match(failed.stdout, /diff\n\nAntigravity review failed\.\n/);
      assert.match(failed.stdout, expected);
      assert.equal(/Raw final message:\n\n```text\nNo problem found\./.test(failed.stdout), behavior === "success-exit-1");
      assert.match(readJobs(failed.agy)[0].summary, /^`agy` .*\(exit \d\)/);
    }
  });

  test("a change above the limit goes into patch files, which are named by full path and then removed", async () => {
    for (const command of COMMANDS) {
      const repo = makeRepo();
      writeText(path.join(repo, "big.txt"), bigText("STAGED_END"));
      git(repo, "add", "big.txt");
      writeText(path.join(repo, "new.txt"), "UNTRACKED_TEXT\n");
      const before = readTree(repo);
      const { status, stderr, sent, prompt, files, runs, agy } = await review(command, repo);

      assert.equal(status, 0, stderr);
      assert.deepEqual(Object.keys(files).map((name) => name.split("-")[0]).sort(), ["staged", "unstaged", "untracked"]);
      assert.ok(Object.values(files).some((text) => text.endsWith("+STAGED_END\n")));
      for (const name of Object.keys(files)) {
        assert.ok(prompt.includes(`- ${path.join(agy.dataDir, "runs", readJobs(agy)[0].id, "work", name)} (`), name);
      }
      assert.match(prompt, /Read the patch files listed below/);
      assert.doesNotMatch(prompt, /STAGED_END|UNTRACKED_TEXT|items\[0\]/);
      assert.ok(Buffer.byteLength(sent) <= LIMIT);
      assert.equal(fs.existsSync(runs[0].cwd), false);
      assertUnchanged(repo, before, command);
    }
  });

  test("a branch change above the limit goes into patch files without local edits", async () => {
    const repo = makeRepo();
    writeText(path.join(repo, "big.txt"), bigText("BRANCH_END"));
    git(repo, "add", ".");
    makeBranch(repo);
    writeText(path.join(repo, "big.txt"), "LOCAL_EDIT\n");
    const { status, prompt, files } = await review("review", repo, { args: ["--base", "main"] });

    assert.equal(status, 0);
    assert.deepEqual(Object.keys(files).sort(), ["branch-001.patch", "branch-002.patch"]);
    assert.ok(files["branch-001.patch"].endsWith("+BRANCH_END\n"));
    assert.doesNotMatch(`${prompt}${Object.values(files).join("")}`, /LOCAL_EDIT/);
  });

  test("a no-break space at the end of the last file name of a branch review is kept", async () => {
    const repo = makeRepo();
    writeText(path.join(repo, "src", "app.js"), bigText("end"));
    writeText(path.join(repo, "z.txt\u00a0"), "text\n");
    git(repo, "add", ".");
    const { status, prompt, files } = await review("review", makeBranch(repo), { args: ["--base", "main"] });

    assert.equal(status, 0);
    assert.equal(Object.keys(files).length, 2);
    assert.ok(prompt.includes("src/app.js\nz.txt\u00a0\n\n## Patch Files"));
  });

  test("the whole message counts for the limit, not only the diff", async () => {
    const repo = makeRepo();
    // Each quote takes two bytes in the message, so a diff of 100 KiB does not fit.
    writeText(path.join(repo, "src", "app.js"), `${'"'.repeat(99)}\n`.repeat(1000));
    const { status, sent, files } = await review("review", repo);

    assert.equal(status, 0);
    assert.deepEqual(Object.keys(files), ["unstaged-001.patch"]);
    assert.ok(Buffer.byteLength(sent) <= LIMIT);
  });

  test("untracked text that the prompt would cut or that is too long goes whole into patch files", async () => {
    for (const [size, count] of [[150, 1], [30, 1], [20, 8]]) {
      const repo = makeRepo();
      git(repo, "checkout", "-q", "--", ".");
      const text = bigText("LAST_LINE").slice(-size * 1024);
      const names = Array.from({ length: count }, (_, index) => `part-${index}.txt`);
      for (const name of names) {
        writeText(path.join(repo, name), text);
      }
      const { status, prompt, files } = await review("review", repo);

      assert.equal(status, 0);
      assert.deepEqual(Object.values(files), names.map(() => text));
      assert.doesNotMatch(prompt, /LAST_LINE|The list of the patch files/);
    }
  });

  test("a change to very many files names one list file, which names every patch", async () => {
    const repo = makeRepo();
    for (let index = 0; index < 900; index += 1) {
      writeText(path.join(repo, `${"long-name-".repeat(8)}${index}.txt`), "text\n");
    }
    const { status, stderr, prompt, sent, files, agy } = await review("adversarial-review", repo);

    assert.equal(status, 0, stderr);
    const work = path.join(agy.dataDir, "runs", readJobs(agy)[0].id, "work");
    assert.ok(prompt.includes(`The list of the patch files is in ${path.join(work, "patches.txt")}.`));
    assert.ok(Buffer.byteLength(sent) <= LIMIT);
    const { "patches.txt": list, ...patches } = files;
    assert.equal(Object.keys(patches).length, 901);
    for (const name of Object.keys(patches)) {
      assert.ok(list.includes(`- ${path.join(work, name)} (`), name);
    }
  });

  test("a focus text that does not fit is refused before the run, with the size and the limit", async () => {
    const repo = makeRepo();
    // Such a character takes six bytes, so the focus passes the limit and still fits on a Windows command line.
    const { status, stderr, runs, agy } = await review("adversarial-review", repo, { args: ["--scope", "working-tree", "\u0001".repeat(22000)] });
    assert.equal(status, 1);
    assert.match(stderr, /The review prompt is \d+ KiB; the limit is 128 KiB\./);
    assert.deepEqual(runs, []);
    assert.deepEqual(agy.runFolders(), []);
  });

  test("the API key is in no message, patch file, output or stored file", async () => {
    for (const big of [false, true]) {
      const repo = makeRepo();
      writeText(path.join(repo, ".env"), `GEMINI_API_KEY=${KEY}\n`);
      writeText(path.join(repo, "staged.txt"), `${big ? bigText("end") : ""}key ${KEY}\n`);
      git(repo, "add", "staged.txt");
      const working = await review("adversarial-review", repo, { args: ["--scope", "working-tree", "look", "at", KEY], env: { GEMINI_API_KEY: KEY } });
      git(repo, "checkout", "-qb", `feature-${KEY}`);
      git(repo, "add", ".");
      git(repo, "commit", "-qm", `use ${KEY}`);
      const branch = await review("adversarial-review", repo, { args: ["--base", "main", "--json"], env: { GEMINI_API_KEY: KEY } });

      assert.ok(working.prompt.includes("User focus: look at [GEMINI_API_KEY]\n"));
      for (const { status, stdout, stderr, sent, files, agy } of [working, branch]) {
        assert.equal(status, 0, stderr);
        assert.equal(Object.keys(files).length > 0, big);
        const seen = [stdout, stderr, sent, ...Object.values(files), ...Object.values(readTree(agy.dataDir))].join("\n");
        assert.ok(!seen.includes(KEY));
        assert.ok(`${sent}${Object.values(files).join("")}`.includes("key [GEMINI_API_KEY]"));
      }
    }
  });

  test("with the API key set, binary changes and renames are only named", async () => {
    const bytes = (seed) => Buffer.from(Array.from({ length: 4000 }, (_, index) => (index * seed) % 256));
    const makeBinaryRepo = (big) => {
      const repo = makeTempDir();
      initGitRepo(repo);
      git(repo, "config", "diff.renames", "true");
      for (const [name, seed] of [["staged.bin", 3], ["old.bin", 5], ["old-changed.bin", 7]]) {
        fs.writeFileSync(path.join(repo, name), bytes(seed));
      }
      git(repo, "add", ".");
      git(repo, "commit", "-qm", "init");
      git(repo, "checkout", "-qb", "feature");
      git(repo, "mv", "old.bin", "new.bin");
      git(repo, "mv", "old-changed.bin", "new-changed.bin");
      fs.writeFileSync(path.join(repo, "new-changed.bin"), Buffer.concat([bytes(7), Buffer.from([0, 1])]));
      fs.writeFileSync(path.join(repo, "staged.bin"), bytes(9));
      if (big) {
        writeText(path.join(repo, "big.txt"), bigText("end"));
      }
      git(repo, "add", ".");
      return repo;
    };
    for (const big of [false, true]) {
      const first = makeTempDir();
      initGitRepo(first);
      fs.writeFileSync(path.join(first, "first.bin"), bytes(3));
      writeText(path.join(first, "big.txt"), big ? bigText("end") : "small\n");
      git(first, "add", ".");
      const branch = makeBinaryRepo(big);
      git(branch, "commit", "-qm", "change");
      for (const [repo, args, names] of [
        [first, ["--scope", "working-tree"], ["first.bin"]],
        [makeBinaryRepo(big), ["--scope", "working-tree"], ["staged.bin", "new-changed.bin"]],
        [branch, ["--base", "main"], ["staged.bin", "new-changed.bin"]]
      ]) {
        const [withKey, withoutKey] = await Promise.all([KEY, ""].map((key) => review("review", repo, { args, env: { GEMINI_API_KEY: key } })));
        const [seen, plain] = [withKey, withoutKey].map(({ prompt, files }) => [prompt, ...Object.values(files)].join("\n"));
        assert.equal(Object.keys(withKey.files).length > 0, big);
        for (const name of names) {
          assert.match(seen, new RegExp(`^Binary files .*${name} differ$`, "m"));
        }
        if (repo !== first) {
          assert.match(seen, /^rename from old\.bin\nrename to new\.bin$/m);
        }
        assert.doesNotMatch(seen, /GIT binary patch/);
        assert.match(plain, /GIT binary patch/);
      }
    }
  });

  test("a review sends no file behind a folder link or junction that leads outside the repo", async () => {
    const outside = makeTempDir();
    writeText(path.join(outside, "secret.txt"), "OUTSIDE_TEXT\n");
    const repo = makeRepo();
    // A junction needs no extra rights on Windows.
    fs.symlinkSync(outside, path.join(repo, "linkdir"), IS_WINDOWS ? "junction" : "dir");
    const inline = await review("review", repo);
    writeText(path.join(repo, "big.txt"), bigText("end"));
    const above = await review("review", repo);

    assert.deepEqual([inline.status, above.status], [0, 0]);
    assert.ok(Object.keys(above.files).length > 0);
    for (const { prompt, files } of [inline, above]) {
      assert.match(prompt, /linkdir/);
      assert.doesNotMatch(`${prompt}${Object.values(files).join("")}`, /OUTSIDE_TEXT|secret\.txt/);
    }
  });

  test("focus text with shell characters stays as it is, in a repo path with spaces", async () => {
    const repo = path.join(makeTempDir(), "repo with spaces & more");
    fs.mkdirSync(repo);
    makeRepo(repo);
    const focus = "$(touch pwned) & echo \"hi\" | more; 'quoted' %PATH% `id` {{REVIEW_INPUT}}";
    const { status, prompt } = await review("adversarial-review", repo, { args: ["--scope", "working-tree", focus] });

    assert.equal(status, 0);
    assert.ok(prompt.includes(`User focus: ${focus}\n`));
    assert.equal(fs.existsSync(path.join(repo, "pwned")), false);
  });

  test("the text of a slash command reaches agy as typed, without its options, and its file is removed", async () => {
    const repo = makeBranch();
    const focus = 'look at $(id), `id` and $HOME: "two  words", it\'s in C:\\new\\x\n\n- is "--scope" or \'--base\' right?';
    const file = await writeHandoffFile({ cwd: repo, env: setUpAgy().env }, `--wait --base "main" ${focus} --model gemini-4-neon-low\n`);
    const { status, stderr, prompt, runs } = await review("adversarial-review", repo, { args: ["--args-file", file] });

    assert.equal(status, 0, stderr);
    assert.ok(prompt.includes(focus), prompt);
    assert.ok(!prompt.includes("--wait"));
    assert.equal(runs[0].args[runs[0].args.indexOf("--model") + 1], "gemini-4-neon-low");
    assert.ok(!fs.existsSync(path.dirname(file)));
  });

  test("a file with no text runs a plain review, and a file of the user stays", async () => {
    const file = writeText(path.join(makeTempDir(), "text.txt"), "");
    const { status, stderr } = await review("review", makeRepo(), { args: ["--args-file", file] });
    assert.equal(status, 0, stderr);
    assert.ok(fs.existsSync(file));
  });

  test("an adversarial review shows the findings and has the schema in its prompt", async () => {
    const { stdout, prompt, agy } = await review("adversarial-review", makeRepo());
    assert.match(stdout, /Verdict: needs-attention/);
    assert.match(stdout, /\[high\] Missing empty-state guard \(src\/app\.js:1\)/);
    assert.match(prompt, /You are Antigravity performing an adversarial software review/);
    assert.match(prompt, /<output_schema>\n\{\n {2}"\$schema"/);
    assert.doesNotMatch(prompt, /\{\{[A-Z_]+\}\}/);
    assert.equal(readJobs(agy)[0].summary, "Do not ship yet.");
  });

  test("the verdict is read from JSON in one code fence, also with text around it", async () => {
    for (const answer of [FENCED, `Fine; treated as alive.\n\n${FENCED}`, `${FENCED}\nThat is the verdict.`, `Here:\r\n${FENCED.replaceAll("\n", "\r\n")}\r\n`]) {
      const { status, stdout } = await review("adversarial-review", makeRepo(), { args: ["--json"], env: { FAKE_AGY_ANSWER: answer } });
      assert.equal(status, 0, answer);
      assert.deepEqual(JSON.parse(stdout).result, REVIEW);
    }
  });

  test("an answer with no usable verdict fails the job, says why and keeps the text", async () => {
    const { file, ...noFile } = FINDING;
    assert.ok(file);
    for (const [answer, expected] of [
      ["The change looks fine to me.", /JSON/],
      [`${FENCED}\n${FENCED}`, /JSON/],
      [FENCED.slice(0, -4), /JSON/],
      ["", /without an answer, so the review has no verdict/],
      ["null", /schema: The review output must be of type object\./],
      [JSON.stringify({ ...REVIEW, verdict: "maybe" }), /schema: `verdict` must be one of: approve, needs-attention\./],
      [JSON.stringify({ ...REVIEW, findings: [noFile] }), /schema: `findings\[0\]` is missing `file`\./],
      [JSON.stringify({ ...REVIEW, constructor: "x" }), /schema: The review output has the unknown field `constructor`\./]
    ]) {
      const { status, stdout, agy } = await review("adversarial-review", makeRepo(), { args: ["--json"], env: { FAKE_AGY_ANSWER: answer } });
      const payload = JSON.parse(stdout);
      assert.equal(status, 1, answer);
      assert.match(payload.parseError, expected);
      assert.deepEqual([payload.result, payload.rawOutput], [null, answer]);
      assert.equal(readJobs(agy)[0].status, "failed");
    }
  });

  test("a review's job summary skips headings and bold labels, and keeps a bold sentence without its markers", async () => {
    for (const [answer, summary] of [
      ["## Review\n---\n**Findings:**\n- The loop skips the last item.\n", "- The loop skips the last item."],
      ["**The change breaks the empty case.**\n\nDetails follow.\n", "The change breaks the empty case."],
      ["# Review\n\n**Summary**\n", "Review completed."]
    ]) {
      const { agy } = await review("review", makeRepo(), { env: { FAKE_AGY_ANSWER: answer } });
      assert.equal(readJobs(agy)[0].summary, summary);
    }
  });

  test("a review that a signal stops leaves no run folder", { skip: IS_WINDOWS && "Windows has no such signal" }, async () => {
    const repo = makeRepo();
    writeText(path.join(repo, "big.txt"), bigText("end"));
    for (const [signal, code] of [["SIGTERM", 143], ["SIGINT", 130]]) {
      const agy = setUpAgy("hang");
      const child = spawn(process.execPath, [COMPANION, "review"], { cwd: repo, env: agy.env, stdio: "ignore" });
      const exited = new Promise((resolve) => child.once("exit", (exitCode) => resolve(exitCode)));
      await waitFor(() => readFakeAgyRuns(agy.binDir)[0]?.files);
      assert.equal(agy.runFolders().length, 1);
      child.kill(signal);
      assert.equal(await exited, code);
      assert.deepEqual(agy.runFolders(), []);
    }
  });
});
