// Changed from upstream codex-plugin-cc (Apache-2.0), through copilot-plugin-cc: a long option is split at
// the first "=" only, so its value keeps any later "="; the raw text keeps Windows paths, apostrophes and
// empty values in quotes.
export function parseArgs(argv, config = {}) {
  const valueOptions = new Set(config.valueOptions ?? []);
  const booleanOptions = new Set(config.booleanOptions ?? []);
  const aliasMap = config.aliasMap ?? {};
  const options = {};
  const positionals = [];
  let passthrough = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (passthrough) {
      positionals.push(token);
      continue;
    }

    if (token === "--") {
      passthrough = true;
      continue;
    }

    if (!token.startsWith("-") || token === "-") {
      positionals.push(token);
      continue;
    }

    if (token.startsWith("--")) {
      const separator = token.indexOf("=");
      const rawKey = separator === -1 ? token.slice(2) : token.slice(2, separator);
      const inlineValue = separator === -1 ? undefined : token.slice(separator + 1);
      const key = aliasMap[rawKey] ?? rawKey;

      if (booleanOptions.has(key)) {
        options[key] = inlineValue === undefined ? true : inlineValue !== "false";
        continue;
      }

      if (valueOptions.has(key)) {
        const nextValue = inlineValue ?? argv[index + 1];
        if (nextValue === undefined) {
          throw new Error(`Missing value for --${rawKey}`);
        }
        options[key] = nextValue;
        if (inlineValue === undefined) {
          index += 1;
        }
        continue;
      }

      positionals.push(token);
      continue;
    }

    const shortKey = token.slice(1);
    const key = aliasMap[shortKey] ?? shortKey;

    if (booleanOptions.has(key)) {
      options[key] = true;
      continue;
    }

    if (valueOptions.has(key)) {
      const nextValue = argv[index + 1];
      if (nextValue === undefined) {
        throw new Error(`Missing value for -${shortKey}`);
      }
      options[key] = nextValue;
      index += 1;
      continue;
    }

    positionals.push(token);
  }

  return { options, positionals };
}

export function splitRawArgumentString(raw) {
  const tokens = [];
  let current = null;
  let quote = null;

  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index];
    const next = raw[index + 1];

    // Any other backslash can be part of a Windows path, also the one before the quote that ends it.
    const endsQuote = next === quote && !raw.includes(quote, index + 2);
    if (character === "\\" && (next === "'" || next === "\"") && !endsQuote) {
      current = (current ?? "") + next;
      index += 1;
      continue;
    }

    if (quote) {
      if (character === quote) {
        quote = null;
      } else {
        current += character;
      }
      continue;
    }

    // An apostrophe in ordinary text must not hide the options after it.
    if (
      (character === "'" || character === "\"") &&
      (current === null || current.endsWith("=")) &&
      raw.includes(character, index + 1)
    ) {
      quote = character;
      current ??= "";
      continue;
    }

    if (/\s/.test(character)) {
      if (current !== null) {
        tokens.push(current);
        current = null;
      }
      continue;
    }

    current = (current ?? "") + character;
  }

  if (current !== null) {
    tokens.push(current);
  }

  return tokens;
}
