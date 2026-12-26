// Print the rejected-finding entries of a ticket's review round commits.
// Usage: node collect-rejected.mjs <issue number>
// An entry starts at column 0 with `fixed:`, `rejected:`, `repeat:` or `not applied:`. It ends at a blank
// line, at the next entry or at the end of the body. Only the `rejected:` entries are printed.
// Exit 0: the entries (nothing when there are none). Exit 3: the same whole list, but at least one entry
// of any kind has an indent, a list mark or a capital letter (names the commit and the line on stderr).
// Exit 2: bad arguments (prints the usage line) or git failed (prints "git failed").
//
// Reads the same commits as REVIEW-LOOP.md "Code review round": the first-parent commits in
// origin/main..HEAD whose subject matches `^\[#<n>\] Address review round [0-9]`.
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) {
  console.error("usage: node collect-rejected.mjs <issue number>");
  process.exit(2);
}
const issue = args[0];

let output;
try {
  output = execFileSync(
    "git",
    [
      // A signature check would print its text before a record and break the record split.
      "-c",
      "log.showSignature=false",
      "log",
      "--first-parent",
      `--grep=^\\[#${issue}\\] Address review round [0-9]`,
      "--format=%h%x00%s%x00%b%x1e",
      "origin/main..HEAD"
    ],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }
  );
} catch (error) {
  console.error(`git failed: ${error.stderr?.trim() || error.message}`);
  process.exit(2);
}

const commits = output
  .split("\x1e")
  .filter((record) => record.trim() !== "")
  .map((record) => {
    const [sha, subject, ...body] = record.replace(/^\n/, "").split("\x00");
    return { sha, subject, lines: body.join("\x00").replace(/\r\n/g, "\n").split("\n") };
  })
  // --grep matches a line anywhere in the message. Only a round commit's subject counts.
  .filter((commit) => new RegExp(`^\\[#${issue}\\] Address review round [0-9]`).test(commit.subject));

// Also matches an entry behind an indent or a list mark, or in another letter case, so that none is lost.
const entryStart = /^(\s*(?:(?:[-*+]|\d+[.)])\s*)?)(fixed|rejected|repeat|not applied):/i;
const problems = [];
const printed = [];
for (const commit of commits) {
  let inRejected = false;
  // The added blank line ends the last entry of a body.
  for (const line of [...commit.lines, ""]) {
    const [start, mark, word] = entryStart.exec(line) ?? [];
    let text = line;
    if (start !== undefined) {
      const kind = word.toLowerCase();
      inRejected = kind === "rejected";
      text = `${kind}:${line.slice(start.length)}`;
      if (mark !== "" || word !== kind) {
        problems.push(`${commit.sha} "${commit.subject}": ${JSON.stringify(line)}`);
      }
    }
    if (inRejected) {
      printed.push(text);
    }
    if (line === "") {
      inRejected = false;
    }
  }
}
if (printed.length > 0) {
  process.stdout.write(`${printed.join("\n")}\n`);
}
if (problems.length > 0) {
  console.error("collect-rejected: these lines hold an entry in another form:");
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  console.error("Start each entry at the start of a line: `fixed:`, `rejected:`, `repeat:` or `not applied:`.");
  // process.exit() here could cut a long list that is still being written to a pipe.
  process.exitCode = 3;
}
