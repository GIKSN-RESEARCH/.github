import { Ajv } from "ajv";
import { parseDocument } from "yaml";
import schema from "../../../config/schema.json" with { type: "json" };
import reposSchema from "../../../config/repos.schema.json" with { type: "json" };
import type { Config, GitHub, RepositorySpec } from "./types.js";

const ajv = new Ajv({ allErrors: true, strict: true });
const validate = ajv.compile<Config>(schema);
const validateRepos = ajv.compile(reposSchema);

export function yamlObject(text: string, description: string): Record<string, unknown> {
  const doc = parseDocument(text, { uniqueKeys: true });
  if (doc.errors.length)
    throw new Error(description + ": " + doc.errors.map((e) => e.message).join("; "));
  const value: unknown = doc.toJS({ maxAliasCount: 0 });
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(description + " must be a mapping");
  return value as Record<string, unknown>;
}

export function mergeConfig(
  base: Record<string, unknown>,
  override: Record<string, unknown>,
): Record<string, unknown> {
  const result = structuredClone(base);
  for (const [key, value] of Object.entries(override)) {
    if (["__proto__", "prototype", "constructor"].includes(key))
      throw new Error("Unsafe config key");
    const current = result[key];
    result[key] =
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      current &&
      typeof current === "object" &&
      !Array.isArray(current)
        ? mergeConfig(current as Record<string, unknown>, value as Record<string, unknown>)
        : structuredClone(value);
  }
  return result;
}

export function checkedConfig(value: unknown): Config {
  if (!validate(value)) throw new Error("Invalid config: " + ajv.errorsText(validate.errors));
  try {
    new Intl.DateTimeFormat("en", { timeZone: value.timezone }).format();
  } catch {
    throw new Error("Invalid configured timezone");
  }
  if (value.claims.release_after_days <= value.claims.warn_after_days)
    throw new Error("Claim release must follow warning");
  if (value.stale_prs.close_after_days <= value.stale_prs.warn_after_days)
    throw new Error("PR closure must follow warning");
  for (const entry of value.bootstrap)
    if (!Number.isFinite(Date.parse(entry.expires_at)))
      throw new Error("Invalid bootstrap expiration");
  for (const holiday of value.time.holidays)
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(holiday) ||
      new Date(holiday).toISOString().slice(0, 10) !== holiday
    )
      throw new Error("Invalid holiday date");
  return value;
}

export interface LoadedConfig {
  config: Config;
  repositories: RepositorySpec[];
  notices: string[];
}

export async function loadConfig(
  central: GitHub,
  local: GitHub,
  centralRef: string,
  localRef: string,
): Promise<LoadedConfig> {
  if (!/^[0-9a-f]{40}$/.test(centralRef))
    throw new Error("central-ref must be an immutable commit SHA");
  const [defaults, repositories, override] = await Promise.all([
    central.file("config/defaults.yml", centralRef),
    central.file("config/repos.yml", centralRef),
    local.file(".github/giksn.yml", localRef),
  ]);
  if (defaults === null || repositories === null)
    throw new Error("Central configuration is unavailable; no mutations allowed");
  const repoDoc = yamlObject(repositories, "repos.yml");
  if (!validateRepos(repoDoc))
    throw new Error("Invalid repository registry: " + ajv.errorsText(validateRepos.errors));
  const specs = repoDoc.repos as RepositorySpec[];
  if (new Set(specs.map((r) => r.name.toLowerCase())).size !== specs.length)
    throw new Error("Duplicate repository entry");
  const repo = await local.repository();
  const spec = specs.find((r) => r.name.toLowerCase() === repo.name.toLowerCase());
  if (!spec) throw new Error("Repository is not in the managed registry");
  if (override === null)
    throw new Error("Repository configuration is missing; no mutations allowed");
  const merged = mergeConfig(
    yamlObject(defaults, "defaults.yml"),
    yamlObject(override, "giksn.yml"),
  );
  if (merged.profile !== spec.profile)
    throw new Error("Repository profile does not match the registry");
  return { config: checkedConfig(merged), repositories: specs, notices: [] };
}
