import { checkReviewRuleset } from "./review-policy.js";
import { readFileSync, readdirSync } from "node:fs";
import { Ajv } from "ajv";
import { checkedConfig, mergeConfig, yamlObject } from "../actions/bot/src/config.js";

const ajv = new Ajv({ strict: true, allErrors: true });
function validateFile(file: string, schema: string) {
  const value = yamlObject(readFileSync(file, "utf8"), file);
  const validator = ajv.compile(JSON.parse(readFileSync(schema, "utf8")));
  if (!validator(value)) throw new Error(file + ": " + ajv.errorsText(validator.errors));
  return value;
}
const defaults = validateFile("config/defaults.yml", "config/schema.json");
checkedConfig(defaults);
const registry = validateFile("config/repos.yml", "config/repos.schema.json");
const labels = validateFile("config/labels.yml", "config/labels.schema.json");
const repos = registry.repos as { name: string; profile: string; required_checks: string[] }[];
if (new Set(repos.map((r) => r.name.toLowerCase())).size !== repos.length)
  throw new Error("Duplicate repository name");
for (const repo of repos) {
  if (
    !/^[A-Za-z0-9_.-]+$/.test(repo.name) ||
    new Set(repo.required_checks).size !== repo.required_checks.length
  )
    throw new Error("Invalid repository entry");
}
const common = labels.common as { name: string }[];
if (new Set(common.map((l) => l.name.toLowerCase())).size !== common.length)
  throw new Error("Duplicate common label");
const areas = labels.areas as Record<string, string[]>;
for (const [repo, values] of Object.entries(areas)) {
  if (!repos.some((r) => r.name === repo))
    throw new Error("Label areas reference an unmanaged repository");
  if (new Set(values).size !== values.length || values.some((v) => !/^[a-z][a-z0-9-]*$/.test(v)))
    throw new Error("Invalid area labels");
}
const local = yamlObject(readFileSync(".github/giksn.yml", "utf8"), "central override");
checkedConfig(mergeConfig(defaults, local));
if (local.profile !== "automation") throw new Error("Central must use the automation profile");
for (const file of readdirSync("config/rulesets")) {
  if (!file.endsWith(".json")) continue;
  const rule = JSON.parse(readFileSync("config/rulesets/" + file, "utf8")) as {
    name: string;
    enforcement: string;
    rules: {
      type: string;
      parameters?: {
        required_status_checks?: { context: string; integration_id: number }[];
        strict_required_status_checks_policy?: boolean;
      };
    }[];
    bypass_actors: { actor_type: string; bypass_mode: string }[];
  };
  if (
    !["integrity", "review", "release-tags"].includes(rule.name) ||
    rule.enforcement !== "active" ||
    !Array.isArray(rule.rules)
  )
    throw new Error("Invalid canonical ruleset " + file);
  if (rule.name === "integrity" && rule.bypass_actors.length)
    throw new Error("Integrity cannot have bypass actors");
  if (rule.name === "integrity") {
    const profile = file.replace("integrity-", "").replace(".json", "");
    const expected = repos.find((r) => r.profile === profile)?.required_checks;
    const checks = rule.rules.find((r) => r.type === "required_status_checks")?.parameters;
    if (
      !expected ||
      JSON.stringify(checks?.required_status_checks?.map((c) => c.context)) !==
        JSON.stringify(expected) ||
      checks?.required_status_checks?.some((c) => c.integration_id !== 15368) ||
      checks?.strict_required_status_checks_policy !== true
    )
      throw new Error("Integrity checks must match the profile and GitHub Actions source");
    for (const required of [
      "pull_request",
      "merge_queue",
      "required_linear_history",
      "non_fast_forward",
      "deletion",
    ])
      if (!rule.rules.some((r) => r.type === required))
        throw new Error("Missing integrity rule: " + required);
  }
}
const reviewMode = JSON.parse(readFileSync("config/review-mode.json", "utf8")).mode;
if (reviewMode !== "solo" && reviewMode !== "independent") throw new Error("Unknown review mode");
checkReviewRuleset(JSON.parse(readFileSync("config/rulesets/review.json", "utf8")), reviewMode);
checkReviewRuleset(
  JSON.parse(readFileSync("config/ruleset-templates/review-second-maintainer.json", "utf8")),
  "independent",
);
console.log("Config schemas, profiles, label definitions and canonical rulesets are valid.");
