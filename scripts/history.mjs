// Check text for secrets and private details before it goes into a commit or to GitHub
// (.claude/skills/workflow-common/SENSITIVE-TEXT.md).
// Usage: node scripts/history.mjs scan [--merge-message] [--terms <path>] <file>...
//   Prints the file, the line and the kind of each find, never the value.
//   --merge-message  also finds the words that make GitHub skip a workflow run
//   --terms          a list of private words, one on each line; it must be outside the repo or
//                    ignored by git
// Exit 0: nothing found. Exit 1: a find. Exit 2: bad arguments, or a file that cannot be read or is
// not UTF-8 or UTF-16 text (it still checks the others).
//
// Copied from claude-runway (`main` at e4c91fc), with its comments. Some of them speak of the export,
// `redact` and `leaveOutEncoded`, which only that repo has.
import { isUtf8 } from "node:buffer";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------------------------
// Sensitive text

// One `name=value` of a cookie header. Text in quotes or in brackets (a `[removed: ...]`
// marker, a placeholder such as `[my id]`) is part of the value also when it holds a space.
// A name, a quoted part and a bracket part have at most 200 characters each, so a long run of
// text with no `=`, or many `"` or `[` with no end, costs little time.
const COOKIE_PAIR = /([^\s=;,]{1,200})=((?:"[^"\n]{0,200}"|\[[^\]\n]{0,200}\]|[^\s;])*)/g;
// The attributes of a cookie in a `Set-Cookie` header. They are no secret.
const COOKIE_ATTRIBUTE = /^(?:Expires|Max-Age|Domain|Path|SameSite|Priority)$/i;

// What ends a value that is longer than the limit in its pattern.
const LONG_END = /[;\s"'`<>]|\[removed:/g;

// It needs a letter and a digit, because a UUID of digits only is a sample or an empty id.
const UUID = /(?=[\d-]{0,35}[a-f])(?=[a-f-]{0,35}\d)[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/gi;
// In a made-up sample each letter and each digit is the same as the one before, the next one, or a
// start again (`abc123def456`, `a1b2c3a1b2c3`).
const inOrder = (chars, starts) =>
  [...chars].every((char, at) => at === 0 || starts.includes(char) || [0, 1].includes(char.charCodeAt() - chars.charCodeAt(at - 1)));
const isSample = (part) => inOrder(part.toLowerCase().replace(/[^a-z]/g, ""), "a") && inOrder(part.replace(/\D/g, ""), "01");
const isOneCaseRandom = (part) =>
  part.length >= 12 && /^(?:[a-z\d]+|[A-Z\d]+)$/.test(part) && /[a-z]/i.test(part) && part.match(/\d+/g)?.length > 2 && !isSample(part);
const isMixedCase = (part) => /[a-z]/.test(part) && /[A-Z]/.test(part) && /\d/.test(part) && !isSample(part);
// How often a new piece of the text starts, from 0 (never) to 1 (at each character).
const changeRate = (part, pieces) => (part.match(pieces).length - 1) / (part.length - 1);
// A name in code has a small letter, a capital and a digit too (`base64ToUtf8String`), but it is mostly made
// of short words with a vowel. A random value is not.
const isMostlyWords = (part) => {
  const words = part.match(/[A-Z]?[a-z]{2,}|[A-Z]{3,}/g) ?? [];
  return words.filter((word) => word.length > 2 && /[aeiou]/i.test(word)).join("").length / part.length >= 0.4;
};
const hasFewWords = (part) =>
  part.length >= 14 && !isMostlyWords(part) && changeRate(part, /[A-Z]?[a-z]+|[A-Z]+(?![a-z])|\d+/g) >= 0.3;
// In a path or a link, a UUID or a hash is the name of a file or a commit. A written `\n`, `\r` or `\t` makes no path,
// but `keys\new.pem` is one, because it ends as a file name.
const PATH = /\/|\\[^\\nrt]|(?<![A-Za-z])[A-Za-z]:\\|%2[Ff]/;
const FILE_END = /\.[A-Za-z][A-Za-z\d]{0,9}$/;
// A written line break or tab with a next field after it (`KEY=<hash>\nURL=https://x.io`). After a folder it is the
// start of a folder name (`C:\data\run=1`). The limit keeps a long value fast.
const NEXT_FIELD = /(?<!(?:\\[^\\nrt]|(?<![A-Za-z])[A-Za-z]:\\)[^]{0,200})\\[nrt](?=[\w.-]+=)/;
// A long one is also read with a letter or a digit next to it (`v<hash>`).
const FILE_ID = /(?:[\da-f]-?){32,}|(?<![A-Za-z\d])[\da-f]+(?![A-Za-z\d])/gi;
// More names are read than in the first key patterns, and code uses them a lot, so the value has to look
// random. A marker of this script does not cut a path, and it adds no letter to a value. A value in the query of
// a link or in a connection string is no part of a path.
const looksRandom = (text) =>
  text
    .replace(OWN_MARKER, "_")
    .split(/\\*[\s"'`<>()[\]{}?&;,|]+/)
    .flatMap((piece) => (PATH.test(piece) ? piece.split(NEXT_FIELD) : piece))
    .some((piece) => {
      // When only its end makes it a path, the text before the last backslash can be a value (`<hash>\nexample.com`).
      const from = PATH.test(piece) ? 0 : FILE_END.test(piece) ? piece.lastIndexOf("\\") : -1;
      const rest = from < 0 ? piece : piece.slice(0, from) + piece.slice(from).replace(FILE_ID, "");
      return (
        (rest.match(UUID) ?? []).some((id) => !isSample(id)) ||
        rest.split(/[^\w!^/+#@%~-]+/).some((run) => {
          // A random value can have marks in it, so its parts are also read as one. A list of short codes
          // (`RS256/ES256`) has no part that looks random itself. But it has no `!` or `^`.
          const joined = run.replace(/[^A-Za-z\d]/g, "");
          const isOne =
            (/[!^]/.test(run) && !run.includes("/")) ||
            run.split(/[^A-Za-z\d]+/).some((part) => part.length >= 7 && isMixedCase(part) && !isMostlyWords(part));
          return (
            (isOne && isMixedCase(joined) && hasFewWords(joined)) ||
            run.split(/[^A-Za-z\d!^]+/).some(
              (part) =>
                isOneCaseRandom(part) ||
                (isMixedCase(part) &&
                  // A mark at the end can be the end of a sentence.
                  ((part.length >= 12 && /[!^]+[A-Za-z\d]/.test(part)) ||
                    hasFewWords(part) ||
                    (part.length >= 24 && changeRate(part, /[a-z]+|[A-Z]+|\d+/g) >= 0.45)))
            )
          );
        })
      );
    });

// What can stand around the scheme of an authorization header, also in a table, in HTML and in code. The
// limits keep a long line fast. A line can end only before or after a tag: the look around is one group,
// so a line break matches in one way only.
const MARK = /[ \t\u00a0"'`*_\\[\]]|&(?:nbsp|#(?:32|160|x20|xa0));|(?=(?<=>\s{0,100})|\s{1,100}<)[\r\n]/.source;
const SEPARATOR = /[|:=,>]|<[^<>]{0,100}>/.source;
const HEADER = `(?<![A-Za-z0-9])authorization(?:${MARK}){0,100}(?:${SEPARATOR})(?:${MARK}|${SEPARATOR}){0,100}`;
// What stands between the scheme and its value. After the end of a row or a block, the text is no value of it.
const GAP = `(?:${MARK}|(?!</(?:tr|p|li|div|table|h[1-6])\\b)(?:${SEPARATOR})){1,100}`;

// The parts of the pattern for a key name with a value that looks random. The limits for marks and spaces (up to 6 marks
// after a name, up to 20 spaces before each) keep a long line with many key names fast. More marks or spaces are missed.
const KEY_NAME = /(?:password|passwd|secret|(?<!PublicKey)token|(?:api|private|access|secret)[_-]?key)(?<!\[removed: [^\]\n]{0,40})/.source;
// The marks that close the name. An end tag (`</b>`) is one too, but not the `>` of `token >= x` or `token >> x`.
const NAME_END = /(?:[ \t]{0,20}(?:(?!(?<=[ \t])>[>=])["'`*_>)\]}\\]|<\/[a-z]\w{0,9}>)){0,6}[ \t]*/.source;
// A type before the sign (`token?: string | null =`). Before a value in quotes each name counts, but not a label for a
// hash or an id (`token: trace_id = "<hash>"`), so a type that ends in such a word (`Guid`) is missed. A mark or a short
// word can stand around it (`&'static str`, `*string`, `String?`). The value itself can stand there
// (`token: <value> = "x"`), so it is a group.
// Another name than `string` and `str` needs a space before the `=`: a log field (`token: session="<hash>"`) has none.
// Before any other value only `string` and `str` count, because `token: text=<hash>` looks the same.
const UNION = /(?:[ \t]?\|[ \t]?[\w.<>[\]]{1,40}){0,3}/.source;
const LABEL = /[\w.<>[\]]{0,40}(?:commit|sha\d*|hash|id|rev|ref|md5|digest|checksum|etag|version|fingerprint)(?![\w.<>[\]])/.source;
const QUOTED_TYPE = `(?:\\*|&(?:'[a-z]\\w{0,20}[ \\t]{1,4})?)?(?!${LABEL})([a-z][\\w.<>[\\]]{0,40}${UNION})\\??(?=[ \\t]{1,20}=[ \\t*_\\\\([{]{0,100}["'\`])`;
const TYPE = `\\??:[ \\t]{0,20}(?:${QUOTED_TYPE}|(?:string|str)${UNION})[ \\t]{0,20}=(?![=>])`;
// The start of a text block in YAML, down to its first line. A comment can stand after the sign, and up to 10 empty
// lines before that line. After an empty block that line is the next key.
const TEXT_BLOCK = /:[ \t]{0,20}[|>](?:[+-]\d?|\d[+-]?)?[ \t]{0,20}(?:(?<=[ \t])#[^\r\n]{0,200})?\r?\n(?:[ \t]{0,100}\r?\n){0,10}[ \t]{1,100}(?![ \t]|\S*[ \t]{0,20}:(?:\s|$))/.source;
// The `>` of a tag (`<token>`) is a sign too, but not a `>` after a space with no `<` before the name (`if (token > x)`),
// and not the end of an end tag after the name (`<b>token</b> x`).
const TAG_END = `(?<=[^ \\t]>|<[\\w.:-]{1,60}[ \\t]{1,20}>)(?<!</(?!\\w{0,9}${KEY_NAME}>)[a-z]\\w{0,9}>)`;
const SIGN = `(?:${TYPE}|${TEXT_BLOCK}|:=|=>|[=:]|${TAG_END})[ \\t]{0,100}(?:[*_\\\\][ \\t]{0,100}){0,6}`;
const QUOTED = /(?:[([{][ \t]{0,20}){0,2}(?:(?<!\\)"((?:[^"\\\n]|\\[^\n]){0,3000})"|(?<!\\)'((?:[^'\\\n]|\\[^\n]){0,3000})')/.source;
// The text of a Markdown link (`[<hash>](address)`, `[<hash>][name]`) is no value, also in quotes.
const NO_LINK = /(?!(?:[$({][ \t]{0,20}){0,2}\[[^\]\n]{0,1000}\][([])/.source;
const OPENING = /["'`]?[$({[]{0,3}(?:(?<=["'`$({[])[ \t]{1,20})?/.source;
// A value goes on after a `&`, `*` or `$`, but not into the next field of a query (`&name=`), an entity of HTML (`&amp;`)
// or a hex number in code (`flags&0x9e37`).
const VALUE_CHAR = /(?:[\w+/!@#%^~-]|(?:&(?![\w.-]{1,40}=|[a-z]{2,31}\d{0,2};)|[*$])(?=[\w+/!@#%^~-])(?!0x[\da-f]))/.source;
// It is no call.
const UNQUOTED = `(${VALUE_CHAR}{12,}={0,2})(?![\\w+/!@#%^~-]|=*\\()`;
const AFTER_DOTS = /((?:\.[\w+/!@#%^~-]+(?![\w+/!@#%^~(-]))*(?:\\[^\s"'`<>,;|(){}[\]]|:\d{1,5}\/)?)[^\s"'`<>,;|(){}[\]]{0,4500}/.source;

// The parts of the pattern for a home folder. WSL has the drives of Windows under /mnt, and Windows has the files of
// WSL under \\wsl$ or \\wsl.localhost.
const SLASH = /[\\/]{1,4}/.source;
const HOME_ROOT = /(?!(?<=\\)\\)(?:[\\/]{2,8}[Ww][Ss][Ll](?:\$|\.[Ll][Oo][Cc][Aa][Ll][Hh][Oo][Ss][Tt])[\\/]{1,4}[\w.-]+)?/.source;
const DRIVE = `(?:[A-Za-z]:|${HOME_ROOT}(?:(?:${SLASH}mnt)?${SLASH}[a-z])?)`;
// Before a small `users`, a letter alone is most often a part of a web address (`/v/users/list`), so only `/c` counts.
// Directly before a second home folder (`c:/users//home/<name>`) it is no find, because the name is in that one.
const SMALL_USERS = `(?:[A-Za-z]:|${HOME_ROOT}${SLASH}(?:mnt${SLASH}[a-z]|c))${SLASH}users(?![\\\\/]{1,3}${DRIVE}${SLASH}(?:Users|home)${SLASH})`;

// A secret stops an export, because it is already public. A private detail is only replaced.
// `trim` cuts a match to the part that is the find. `last` is what such a long value can have
// as its last character, and `stop` what ends it. `ok` tells that the value of a match is a find,
// in place of `allowed`. A match with an empty `rest` is no find: `rest` is optional so that the
// search goes on after a long run of characters, and does not read it again from each character in it.
export const PATTERNS = [
  // The whole block, so the key itself is replaced and its hash names this one key. A block with
  // no end line is taken to the end of the text: a key line can have any form (indented, quoted,
  // cut), so nothing after the first line is safe to keep.
  {
    kind: "private key",
    group: "secret",
    re: /-----BEGIN [A-Z ]*PRIVATE KEY-----(?:(?:(?!-----BEGIN )[\s\S])*?-----END [A-Z ]*PRIVATE KEY-----|[\s\S]*)/g
  },
  { kind: "Anthropic key", group: "secret", re: /\bsk-ant-[A-Za-z0-9_-]{20,}/g },
  { kind: "OpenAI key", group: "secret", re: /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}/g },
  { kind: "GitHub token", group: "secret", re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{22,})/g },
  { kind: "AWS key id", group: "secret", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g },
  { kind: "Google key", group: "secret", re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  // Not in claude-runway: `agy` is a Google CLI, so its logs can hold these sign-in tokens.
  {
    kind: "Google token",
    group: "secret",
    re: /\b(?:ya29\.[A-Za-z0-9_.-]{20,}|(?:1\/\/0|GOCSPX-|AQ\.)[A-Za-z0-9_-]{20,})/g
  },
  { kind: "Slack token", group: "secret", re: /\bxox[baprs]-[A-Za-z0-9-]{10,}/g },
  { kind: "JWT", group: "secret", re: /\beyJ[A-Za-z0-9_-]{10,}(?<rest>\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,})?/g },
  { kind: "URL with a password", group: "secret", re: /\b[a-z][a-z0-9+.-]*(?<rest>:\/\/[^\s/:@]+:[^\s/@]+@)?/gi },
  {
    kind: "signed URL",
    group: "secret",
    re: /[?&](?:X-Amz-Signature|X-Amz-Credential|X-Goog-Signature|Signature|sig|token|jwt|access_token)=[A-Za-z0-9%._+/-]{16,}/g
  },
  // The header to the end of the line of its first pair (the pair can start on a later line,
  // as in a pasted block), cut after its last `name=value`. `allowed` then looks at each value in it, so a short value, a
  // placeholder or an attribute does not hide a long value after it, and the find replaces
  // all of them.
  {
    kind: "cookie",
    group: "secret",
    re: /\b(?:Set-)?Cookie:\s*[^\n]*/gi,
    trim: (value) => {
      let end = value.indexOf(":") + 1;
      for (const pair of value.matchAll(COOKIE_PAIR)) {
        end = pair.index + pair[0].length;
      }
      return value.slice(0, end);
    }
  },
  // A value stops at a `[removed:` marker, so `Pwd=[removed: phone number]` in text that was
  // cleaned before is not read as a value. Any other `[` is part of the value, as `$` and `{`
  // are: `allowed` tells a template from a value that only holds one of them.
  {
    kind: "connection string",
    group: "secret",
    re: /\b(?:Password|Pwd|AccountKey|SharedAccessKey)=(?:(?!\[removed:)[^;\s"'`<>]){6,3000}/gi,
    last: /./
  },
  // `_` is a word character, so `\b` would miss a name with a part before it (`DB_PASSWORD`).
  // A quoted value with no closing quote on its line is cut text: it is read as an unquoted one.
  // An unquoted value ends with no punctuation, so the comma after it in prose is not part of it.
  // Its length has a small limit, as in "connection string", because the search looks again from each
  // key name inside a value, and each time it reads up to the limit. `findSensitive` extends a find
  // to the real end of its value, but `allowed` sees only the text up to the limit.
  {
    kind: "password or key value",
    group: "secret",
    re: /(?<![A-Za-z0-9])(?:password|passwd|secret[_-]?(?:access[_-]?)?key|secret|api[_-]?key|access[_-]?token|auth[_-]?token|bearer[_-]?token|client[_-]?secret|[A-Za-z0-9]+_token)["']?\s*[=:]\s*(?:"(?:[^"\\\n]|\\[^\n])*"|'(?:[^'\\\n]|\\[^\n])*'|["']?[^\s"'`<>${}[\]()|,;](?:[^\s"'`<>[;]|\[(?!removed:)){6,3000}[^\s"'`<>${}[\]()|,;])/gi,
    last: /[^${}[\]()|,]/
  },
  // Only with the header name: in prose and in code, `bearer` is a plain word.
  {
    kind: "bearer token",
    group: "secret",
    re: /(?<![A-Za-z0-9])authorization[ \t"'`*\\[\]]{0,200}[:=,][ \t"'`*\\[\]]{0,200}bearer[ \t]+[A-Za-z0-9._~+/-]{16,}=*/gi
  },
  // The name can be the end of another one (`dbPassword`, `my-token`). A text in quotes is read whole, so a
  // space or a dot in it hides nothing. Any other value is no call, and it ends before a next field.
  // The parts after its dots are read too (`name.<value>`), but not the name of a call. The backslash or the port
  // after them is read with them, so that `looksRandom` sees a path (`name.<hash>\keys`, `host.<hash>:8443/app`).
  // A name inside a marker of this script is no key, and a PublicKeyToken is the public id of a .NET library.
  // An escaped quote opens no such text: in JSON inside JSON that text would hold the next fields too.
  // The limit at the end keeps a long line with many key names fast. Values can be lined up in a column, so many
  // spaces can stand before one.
  // A value in the query of a link with no quotes (`token: https://x.io/a?code=<value>`) is left out: an id there
  // (`trace_id=<hash>`) looks the same. A query field that has a key name itself is found.
  {
    kind: "password or key value",
    group: "secret",
    re: new RegExp(`${KEY_NAME}${NAME_END}${SIGN}${NO_LINK}(?:${QUOTED}|${OPENING}${UNQUOTED}${AFTER_DOTS})`, "gi"),
    last: /./,
    stop: /[\s"'`<>,;|(){}[\]]/g,
    ok: ([, type = "", double, single, plain, after]) => {
      if (looksRandom(type)) {
        return true;
      }
      if (plain) {
        // The parts between `&`, `*` and `$` are judged alone, so a value with only short parts is missed: as one, code such
        // as `a*b*c*d` or `$ONE$TWO` would be a find. A path after a mark makes no path of the text before it.
        // In quotes `$` is not joined, because there it starts the name of a variable in code.
        return [plain, plain.split(/[*$]/, 1)[0], plain + after].some((text) => looksRandom(text));
      }
      const text = double ?? single;
      // After a string that ends at the name, only the run directly after the quote counts, as in `allowed`.
      // The marker of a home folder path stands for text that began like that.
      const code = AFTER_STRING.test(text) || text.startsWith("[removed: home folder path]");
      return (
        looksRandom(code ? text.trimStart().match(/^[^\s"'`<>${}[\]()|,;]*/)[0] : text) ||
        // Text with only the characters of a password is no code, so its short parts are also read as one,
        // but not when it is mostly words, or when each part is a word or a short code (`RS256&ES256`).
        (/^[\w+!@#%^~.&*-]+$/.test(text) &&
          text.split(/[^A-Za-z\d]+/).some((part) => part && !/^(?:(?:[A-Z]?[a-z]+|[A-Z]+)\d*[A-Za-z]?|\d+)$/.test(part)) &&
          !isMostlyWords(text.replace(/[^A-Za-z\d]/g, "")) &&
          looksRandom(text.replace(/[&*]/g, "!")))
      );
    }
  },
  {
    kind: "bearer token",
    group: "secret",
    re: new RegExp(`${HEADER}(?:bearer|token)${GAP}([A-Za-z0-9._~+/-]{16,}=*)`, "gi"),
    ok: (match) => looksRandom(match[1])
  },
  {
    kind: "password or key value",
    group: "secret",
    re: new RegExp(`${HEADER}basic${GAP}([A-Za-z0-9+/]{4,}={0,2})(?![A-Za-z0-9+/=])`, "gi"),
    // Prose and words in code can read as base64, but not as base64 of a name, a colon and a password.
    // A token of Azure DevOps has no name before the colon, and a key can be the name with no password. A number
    // and a short code can read as a name, a colon and a sign or two. The text of `echo` ends with a line break.
    ok: (match) => {
      const bytes = Buffer.from(match[1], "base64");
      // Old programs write the text in Latin-1. Of its signs only the letters count: with the others, words such as
      // `textOverflow` read as a login.
      const text = bytes.toString(isUtf8(bytes) ? "utf8" : "latin1");
      if (!isUtf8(bytes) && !/^[ -~\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u00ff]*(?:\r?\n)?$/.test(text)) {
        return false;
      }
      const isLogin = /^(?:[^\p{C}:]+:(?:[^\p{L}\p{N}\p{C}]*[\p{L}\p{N}]\P{C}*|\P{C}{4,})|[^\p{C}:]{16,}:|:\P{C}{8,})(?:\r?\n)?$/u.test(text);
      return isLogin && /\D/.test(match[1]) && bytes.toString("base64") === match[1];
    }
  },
  { kind: "email address", group: "private", re: /[A-Za-z0-9._%+-]+(?<rest>@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})?/g },
  { kind: "phone number", group: "private", re: /(?<![\w+])\+\d[\d ().-]{7,}\d/g },
  {
    kind: "home folder path",
    group: "private",
    // A separator is doubled in JSON text, and doubled again in JSON inside JSON. So a path does
    // not start at the second of two backslashes: that is the middle of a path, as in
    // "src\\home\\Button.tsx".
    // A small `users` counts only after a drive: `/users/<name>` is most often a web address, as in the API of GitHub.
    re: new RegExp(`(?<![\\w.])(?:${DRIVE}${SLASH}(?:Users|home)|${SMALL_USERS})${SLASH}[^\\\\/\\s"'\`<>:|*?()[\\]{},;]+`, "g")
  }
];

// The markers that this script writes in place of text (`redact` and `leaveOutEncoded`).
const OWN_MARKER = new RegExp(
  `\\[removed: (?:${[...PATTERNS.map(({ kind }) => kind), "private term"].join("|")})\\]|\\[left out: \\d+ characters of encoded text\\]`,
  "g"
);

// At github.com only GitHub's own addresses: any other one there can be a person's.
const ALLOWED_EMAIL = /@(?:users\.noreply\.github\.com|example\.(?:com|org|net))$|^(?:noreply|git|actions?)@github\.com$|^noreply@anthropic\.com$/i;
const GENERIC_HOME = /[\\/](?:runner|runneradmin|you|user|username|name|me|public|default|shared)$/i;

// A bracket placeholder, as in docs: `Password=[your-password]`, or a Markdown link
// `[key](url)`. It holds plain words only.
const PLACEHOLDER = /^\[[A-Za-z][A-Za-z _-]*\](?:\([^)]*\))?/;
// Text that stands for a value: the placeholder above, `<...>`, or a template. `${NAME:-text}`
// is no template here, because its default can be a real value.
const TEMPLATE = new RegExp(
  `${PLACEHOLDER.source}|^<[^<>]*>|` +
    /^(?:\$\{[\w.:]+\}|\$\([^()]*\)|\$?\{\{[^{}]*\}\}|\{[\w.]+\}|\$(?:env:)?[a-z_]\w*)[.,:!?)\]}*]*/.source,
  "i"
);
// `{...}` and `$name` can also hold a key: a long word with a small letter, a capital and a digit.
const KEY_AS_TEMPLATE = /^[{$](?=\w{12})(?=\w*[a-z])(?=\w*[A-Z])\w*\d/;
// True when nothing but `end` follows the template. A value with more text is still a find.
// `parts` is the text around the markers of this script. The `x` that stands for a marker must
// not count as the small letter of a key.
const isTemplate = (parts, end = /^$/) => {
  const text = parts.join("x");
  const rest = text.replace(TEMPLATE, "");
  return rest !== text && end.test(rest) && !KEY_AS_TEMPLATE.test(parts.join(""));
};

// In code, a string can end after the `=` or `:` of a key name (`"name=" + other`). Then its closing
// quote reads as the opening quote of a value that starts with one of these.
const AFTER_STRING = /^[\s.,;:)\]}+|&?=<>/*%"'\\-]/;

// `from` is the text from the start of the value on.
function allowed(kind, value, from) {
  if (kind === "connection string") {
    // The value stops at a space and at a marker, and a template can hold both: then the rest of
    // the line tells. Else a private word that was replaced in a template would make a find.
    const start = value.indexOf("=") + 1;
    // The limit keeps a long line with many templates fast. The `~` keeps a cut from reading as the end
    // of the line: else a template with a real value directly after the cut would pass.
    const [line] = from.slice(start, start + 3000).split("\n", 1);
    return /^[${[]/.test(line) && isTemplate((line.length < 3000 ? line : `${line}~`).split(OWN_MARKER), /^(?:$|[;\s"'`<>])/);
  }
  if (kind === "cookie") {
    // Each value is looked at. In a `Set-Cookie` header the first pair is the cookie; a pair
    // after it with the name of an attribute (`Max-Age`, `Domain`) is no secret.
    const set = /^Set-/i.test(value);
    let first = true;
    for (const pair of value.matchAll(COOKIE_PAIR)) {
      const attribute = set && !first && COOKIE_ATTRIBUTE.test(pair[1]);
      first = false;
      // A value counts without its `[removed: ...]` markers, and needs 8 characters to be a
      // find. A placeholder can be in quotes.
      const text = pair[2].replace(/\[removed: [^\]\n]*\]/g, "");
      if (!attribute && text.length >= 8 && text.replace(/^"(.*)"$/, "$1").replace(PLACEHOLDER, "") !== "") {
        return false;
      }
    }
    return true;
  }
  if (kind === "email address") {
    return ALLOWED_EMAIL.test(value);
  }
  if (kind === "phone number") {
    const digits = value.replace(/\D/g, "").length;
    return digits < 9 || digits > 15;
  }
  if (kind === "home folder path") {
    return GENERIC_HOME.test(value);
  }
  if (kind === "bearer token") {
    return /[ \t](?=[A-Z_]*_)[A-Z_]*(?:TOKEN|KEY|SECRET|HERE)$/.test(value);
  }
  if (kind === "password or key value") {
    // Prose ("the secret: something") and code (`secret = path.join(...)`) are common. After a
    // colon, and after an equals sign with spaces and no quote, only a value that looks like a
    // key counts.
    const match = /(\s*)([=:])\s*(["']?)/.exec(value);
    // The parts around the markers of this script: a check of text that it cleaned must pass.
    const parts = value.slice(match.index + match[0].length).replace(/["']$/, "").split(OWN_MARKER);
    if (parts.join("").length < 8 || isTemplate(parts)) {
      return true;
    }
    // A sentence can hold a date or a file name, so its words have a stricter rule. The first word
    // does not: a password can have a space after it. But it ends at a quote, a bracket or a comma,
    // because a sentence can start with a template, a list or a quoted file name. The `~` keeps the
    // rest of a word that was replaced in part from passing as a whole word. With no quote, the text
    // after the first word is most often code, such as the arguments of a call. So it counts only in
    // the form `name=value`, and not when the first word is a call. There a comma can start the next
    // assignment (`next_token=page.next_token,timeout=30000`), which is no part of the value.
    const first = parts[0].match(/^[^\s"'`<>${}[\]()|,;]+/) ?? [];
    const words = /\s/.test(parts.join(""))
      ? parts.join("~").split(/[\s()[\]"'`\\]+/).filter((word) => /^[\w+/=]{12,}[.,:;!?]*$/.test(word))
      : parts.map((part) => (match[3] === "" ? part.replace(/,[A-Za-z_$][\w$]*=[^=].*/, "") : part));
    // Such a text is most often code, so only the run of characters directly after the quote counts.
    // A marker at the start can stand for text that began with one of these characters, so it counts
    // as one: else the cleaned text would have a find that the text before it did not have.
    const code = match[3] !== "" && (parts[0] === "" || AFTER_STRING.test(parts[0]));
    if (code && !(first[0]?.length >= 8)) {
      return true;
    }
    const all = match[3] !== "" || (match[0] === "=" && !parts[0].startsWith("(", first[0]?.length));
    const keyLike = [...first, ...(all && !code ? words : [])].some((word) => word.length >= 12 && /\d/.test(word) && /[A-Za-z]/.test(word));
    // Other `_token` names are common in code: `next_token=page.next_token`.
    const generic = /^(?!(?:access|auth|bearer)_)[a-z0-9]+_token/i.test(value);
    const config = !generic && match[2] === "=" && (match[3] !== "" || match[1] === "");
    return !config && !keyLike;
  }
  return false;
}

// The finds in a text, in the order of the text. Finds that overlap become one find.
export function findSensitive(text, terms = []) {
  const finds = [];
  for (const { kind, group, re, trim, last, stop = LONG_END, ok } of PATTERNS) {
    const search = new RegExp(re.source, re.flags);
    // A value that starts inside a long value ends where that one ends, so the end is looked for once.
    let longEnd = 0;
    let match;
    while ((match = search.exec(text)) !== null) {
      if (match.groups && match.groups.rest === undefined) {
        continue;
      }
      const value = trim ? trim(match[0]) : match[0];
      const end = match.index + value.length;
      // A value that ends with its closing quote is complete.
      if (last && end > longEnd && !/["']/.test(text[end - 1])) {
        stop.lastIndex = end;
        longEnd = stop.exec(text)?.index ?? text.length;
        while (!last.test(text[longEnd - 1])) {
          longEnd -= 1;
        }
      }
      const passed = ok ? !ok(match) : allowed(kind, value, text.slice(match.index));
      if (!passed) {
        finds.push({ kind, group, index: match.index, value: text.slice(match.index, Math.max(end, longEnd)) });
      }
      // A value can hold another key, also one whose own value goes on after the end of this one.
      // In a "connection string" both values end at the same place, so a find covers the inner key.
      if (ok || kind === "password or key value" || (kind === "connection string" && passed)) {
        search.lastIndex = match.index + 1;
      }
    }
  }
  // An empty word would match at every position, with no end. The search runs on the text
  // itself: a lower-case copy can have another length, so its indexes would be wrong.
  // A word inside a marker of this script is no find: else a listed `home` would make each check
  // fail on `[removed: home folder path]`.
  const markers = [...text.matchAll(OWN_MARKER)].map((match) => [match.index, match.index + match[0].length]);
  for (const term of terms.filter((word) => word.trim() !== "")) {
    const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
    for (const match of text.matchAll(re)) {
      if (!markers.some(([from, to]) => match.index >= from && match.index + match[0].length <= to)) {
        finds.push({ kind: "private term", group: "private", index: match.index, value: match[0] });
      }
    }
  }
  // Finds that overlap become one find over the whole span. It is a secret when one of them is,
  // so a private word can never hide a secret, and no part of either stays in the text.
  finds.sort((a, b) => a.index - b.index || b.value.length - a.value.length);
  const kept = [];
  for (const find of finds) {
    const last = kept[kept.length - 1];
    if (last && find.index < last.index + last.value.length) {
      const end = Math.max(last.index + last.value.length, find.index + find.value.length);
      if (find.group === "secret" && last.group !== "secret") {
        last.kind = find.kind;
        last.group = "secret";
      }
      last.value = text.slice(last.index, end);
    } else {
      kept.push({ ...find, line: (last?.line ?? 1) + text.slice(last?.index ?? 0, find.index).split("\n").length - 1 });
    }
  }
  return kept;
}

const encodingOf = (bytes) => ({ fffe: "utf-16le", feff: "utf-16be" })[bytes.toString("hex", 0, 2)] ?? "utf-8";

// Text in another encoding would match no pattern and count as clean, so it is an error. A NUL
// character is the sign of UTF-16 with no mark, of UTF-32 and of a binary file.
export function decodeText(bytes) {
  let text = "\0";
  try {
    text = new TextDecoder(encodingOf(bytes), { fatal: true }).decode(bytes);
  } catch {
    // The error below says it.
  }
  if (text.includes("\0")) {
    throw new Error("it is not UTF-8 or UTF-16 text; check it by hand");
  }
  return text;
}

export function readTerms(file) {
  return decodeText(fs.readFileSync(file))
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "");
}

// ---------------------------------------------------------------------------------------------
// Command line

const posix = (p) => p.split(path.sep).join("/");

class Failure extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

// The path with each symbolic link in it followed. A part that does not exist yet (a file that
// the command will write) stays as it is, after the real path of the folder that exists.
function realPath(file) {
  let at = path.resolve(file);
  const rest = [];
  while (!fs.existsSync(at) && path.dirname(at) !== at) {
    rest.unshift(path.basename(at));
    at = path.dirname(at);
  }
  // The native form also follows a Windows short name. A root that cannot be read (a drive
  // that does not exist) stays as text; the read of the file then fails with its own message.
  try {
    return path.join(fs.realpathSync.native(at), ...rest);
  } catch {
    return path.join(at, ...rest);
  }
}

// True when the path is inside the repo and git does not ignore it. The real paths are
// compared, so a path through a symbolic link (the temp folder on macOS) is seen as it is.
// A file that is a symbolic link itself counts in two places: where it points, and where the
// link is, because a write replaces the link with a file there.
function inRepo(root, file, git) {
  const base = realPath(root);
  const full = path.resolve(file);
  return [realPath(full), path.join(realPath(path.dirname(full)), path.basename(full))].some((place) => {
    const rel = path.relative(base, place);
    // Outside the repo: the path goes up a folder. A name that only starts with two dots
    // (`..local`) is a name inside the repo.
    if (rel === ".." || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
      return false;
    }
    try {
      git(["check-ignore", "-q", posix(rel)]);
      return false;
    } catch {
      return true;
    }
  });
}

// The forms that GitHub documents under "Skipping workflow runs".
const SKIPS_CI = /\[(?:skip (?:ci|actions)|(?:ci|actions) skip|no ci)\]|^skip-checks:[ \t]*true\s*$/i;

function main(argv) {
  const [command, ...rest] = argv;
  const options = {};
  const names = [];
  for (let index = 0; index < rest.length; index += 1) {
    if (rest[index] === "--terms") {
      index += 1;
      if (rest[index] === undefined) {
        return usage();
      }
      options.terms = rest[index];
    } else if (rest[index] === "--merge-message") {
      options["merge-message"] = true;
    } else if (rest[index].startsWith("--")) {
      return usage();
    } else {
      names.push(rest[index]);
    }
  }
  if (command !== "scan" || names.length === 0) {
    return usage();
  }
  const git = (args) => execFileSync("git", args, { stdio: "ignore" });
  const termsOf = () => {
    if (options.terms === undefined) {
      return [];
    }
    if (inRepo(process.cwd(), options.terms, git)) {
      throw new Failure(2, "--terms must name a file outside the repo, or one that git ignores");
    }
    try {
      return readTerms(options.terms);
    } catch (error) {
      throw new Failure(2, `cannot read the --terms file: ${error.message}`);
    }
  };
  try {
    const terms = termsOf();
    let found = 0;
    let failed = false;
    for (const name of names) {
      let text;
      try {
        text = decodeText(fs.readFileSync(name)).replace(/\r\n/g, "\n");
      } catch (error) {
        console.error(`cannot read ${name}: ${error.message}`);
        failed = true;
        continue;
      }
      for (const find of findSensitive(text, terms)) {
        console.log(`${name}:${find.line}: ${find.kind}`);
        found += 1;
      }
      for (const [index, line] of options["merge-message"] ? text.split("\n").entries() : []) {
        if (SKIPS_CI.test(line)) {
          console.log(`${name}:${index + 1}: words that skip CI`);
          found += 1;
        }
      }
    }
    if (failed) {
      return 2;
    }
    return found > 0 ? 1 : 0;
  } catch (error) {
    if (!(error instanceof Failure)) {
      throw error;
    }
    console.error(error.message);
    return error.code;
  }
}

function usage() {
  console.error("usage: node scripts/history.mjs scan [--merge-message] [--terms <path>] <file>...");
  return 2;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
