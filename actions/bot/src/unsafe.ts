import { parse } from "smol-toml";
import type { ChangedFile, CheckResult, Config, Context, Finding, GitHub } from "./types.js";

// Retain positions while removing comments and literals, including nested block comments.
export function rustCode(source: string): string {
  const output = source.split("");
  function erase(start: number, end: number) {
    for (let n = start; n < end; n++) if (source[n] !== "\n") output[n] = " ";
  }
  let i = 0;
  while (i < source.length) {
    if (source.startsWith("//", i)) {
      const end = source.indexOf("\n", i);
      const stop = end < 0 ? source.length : end;
      erase(i, stop);
      i = stop;
      continue;
    }
    if (source.startsWith("/*", i)) {
      let end = i + 2,
        depth = 1;
      while (end < source.length && depth) {
        if (source.startsWith("/*", end)) {
          depth++;
          end += 2;
        } else if (source.startsWith("*/", end)) {
          depth--;
          end += 2;
        } else end++;
      }
      erase(i, end);
      i = end;
      continue;
    }
    const raw = /^(?:br|cr|r)(#{0,255})"/.exec(source.slice(i));
    if (raw) {
      const marker = '"' + (raw[1] ?? "");
      const found = source.indexOf(marker, i + raw[0].length);
      const end = found < 0 ? source.length : found + marker.length;
      erase(i, end);
      i = end;
      continue;
    }
    const rawIdentifier = /^r#[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(i));
    if (rawIdentifier) {
      const end = i + rawIdentifier[0].length;
      erase(i, end);
      i = end;
      continue;
    }
    if (source[i] === '"') {
      let end = i + 1;
      while (end < source.length) {
        if (source[end] === "\\") end += 2;
        else if (source[end++] === '"') break;
      }
      erase(i, Math.min(end, source.length));
      i = end;
      continue;
    }
    const character = /^'(?:\\(?:u\{[0-9a-fA-F_]+\}|x[0-9a-fA-F]{2}|.)|[^'\\])'/u.exec(
      source.slice(i),
    );
    if (character) {
      const end = i + character[0].length;
      erase(i, end);
      i = end;
      continue;
    }
    i++;
  }
  return output.join("");
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function rustLint(manifest: unknown): unknown {
  return record(record(record(manifest).lints).rust).unsafe_code;
}
function documentedUnsafeLint(manifest: unknown): unknown {
  return record(record(record(manifest).lints).clippy).undocumented_unsafe_blocks;
}
function level(value: unknown): unknown {
  return typeof value === "string" ? value : record(value).level;
}

export async function unsafeCheck(
  github: GitHub,
  config: Config,
  context: Context,
  files: ChangedFile[],
): Promise<CheckResult> {
  const findings: Finding[] = [];
  for (const file of files.filter((f) => f.status !== "removed" && f.filename.endsWith(".rs"))) {
    const source = await github.file(
      file.filename,
      context.headSha,
      config.validation.max_file_bytes,
    );
    if (source === null) throw new Error("Changed Rust file could not be read");
    const code = rustCode(source);
    const directory = /^crates\/([^/]+)\//.exec(file.filename)?.[1];
    const allowed = directory !== undefined && config.unsafe.allowed_crates.includes(directory);
    if (/\bunsafe\b/.test(code) && !allowed)
      findings.push({
        code: "unsafe-scope",
        message: file.filename + ": unsafe code is outside the allowed crates.",
      });
    if (/\b(?:allow|expect)\s*\([^)]*\bundocumented_unsafe_blocks\b/.test(code))
      findings.push({
        code: "unsafe-comment-lint",
        message: file.filename + ": the unsafe-comment lint may not be weakened.",
      });
    if (!allowed && /\b(?:allow|expect)\s*\([^)]*\bunsafe_code\b/.test(code))
      findings.push({
        code: "unsafe-lint",
        message: file.filename + ": the unsafe-code restriction may not be weakened.",
      });
  }
  if (config.profile === "rust") {
    const root = await github.file("Cargo.toml", context.headSha, config.validation.max_file_bytes);
    if (root === null) throw new Error("Rust workspace manifest is missing");
    const manifest = parse(root);
    const workspace = record(manifest.workspace);
    if (level(rustLint(workspace)) !== "forbid")
      findings.push({
        code: "workspace-unsafe",
        message: "Workspace unsafe_code must be forbid so crate attributes cannot override it.",
      });
    if (!["deny", "forbid"].includes(String(level(documentedUnsafeLint(workspace)))))
      findings.push({
        code: "workspace-unsafe-comments",
        message: "Workspace clippy::undocumented_unsafe_blocks must be deny or forbid.",
      });
    const tree = await github.tree(context.headSha);
    for (const path of tree.filter((p) => /^crates\/[^/]+\/Cargo\.toml$/.test(p))) {
      const name = path.split("/")[1];
      const allowed = Boolean(name && config.unsafe.allowed_crates.includes(name));
      const content = await github.file(path, context.headSha, config.validation.max_file_bytes);
      if (content === null) throw new Error("Crate manifest could not be read");
      const value = parse(content);
      if (!allowed && record(value.lints).workspace !== true && level(rustLint(value)) !== "forbid")
        findings.push({
          code: "crate-unsafe",
          message: path + ": inherit workspace lints or explicitly forbid unsafe code.",
        });
      if (
        record(value.lints).workspace !== true &&
        !["deny", "forbid"].includes(String(level(documentedUnsafeLint(value))))
      )
        findings.push({
          code: "crate-unsafe-comments",
          message:
            path + ": inherit workspace lints or deny undocumented unsafe blocks explicitly.",
        });
    }
  }
  return { name: "unsafe-scope", findings };
}
