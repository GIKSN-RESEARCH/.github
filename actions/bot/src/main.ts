import * as core from "@actions/core";
import { readFileSync } from "node:fs";
import { Ajv } from "ajv";
import labelsSchema from "../../../config/labels.schema.json" with { type: "json" };
import { checkedConfig, loadConfig, yamlObject } from "./config.js";
import { client, GitHubApi } from "./github.js";
import { resolveIdentity } from "./identity.js";
import { MaintainerResolver } from "./maintainers.js";
import { MutationGuard } from "./guard.js";
import { dcoCheck, policyCheck, titleCheck } from "./checks.js";
import { unsafeCheck } from "./unsafe.js";
import { researchCheck } from "./research.js";
import { syncLabels, updateGuidance } from "./mutations.js";
import type { CheckResult, Context, LabelDefinition } from "./types.js";

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Malformed event object");
  return value as Record<string, unknown>;
}
function sha(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{40}$/.test(value))
    throw new Error("Missing event commit SHA");
  return value;
}
function booleanInput(name: string): boolean {
  const input = core.getInput(name).trim().toLowerCase();
  if (input === "" || input === "false") return false;
  if (input === "true") return true;
  throw new Error(name + " must be true or false");
}
function summary(results: CheckResult[]): string {
  return results
    .map(
      (r) =>
        r.name +
        ": " +
        (r.findings.length ? "\n" + r.findings.map((f) => "- " + f.message).join("\n") : "pass"),
    )
    .join("\n\n");
}

async function run(): Promise<void> {
  const task = core.getInput("task", { required: true });
  if (!["dco", "research", "unsafe-scope", "metadata", "labels", "config-check"].includes(task))
    throw new Error("Unknown task");
  const token = core.getInput("token", { required: true });
  const privateKey = core.getInput("app-private-key");
  core.setSecret(token);
  if (privateKey) core.setSecret(privateKey);
  const ref = core.getInput("central-ref", { required: true });
  const [owner, repo, extra] = (process.env.GITHUB_REPOSITORY ?? "").split("/");
  if (!owner || !repo || extra || owner.toLowerCase() !== "giksn-research")
    throw new Error("Repository is outside GIKSN-RESEARCH");
  const path = process.env.GITHUB_EVENT_PATH;
  if (!path) throw new Error("GITHUB_EVENT_PATH is required");
  const event = object(JSON.parse(readFileSync(path, "utf8")));
  if (task === "metadata" && process.env.GITHUB_EVENT_NAME === "merge_group") {
    core.setOutput("title", "success");
    core.setOutput("policy", "success");
    core.setOutput("summary", "PR metadata was checked before queue admission.");
    return;
  }
  const api = client(token);
  const localReader = new GitHubApi(api, owner, repo);
  const central = new GitHubApi(api, "GIKSN-RESEARCH", ".github");
  const repository = await localReader.repository();
  const eventName = process.env.GITHUB_EVENT_NAME ?? "";
  const number = event.pull_request ? object(event.pull_request).number : null;
  if (number !== null && (typeof number !== "number" || !Number.isSafeInteger(number)))
    throw new Error("Invalid PR number");
  const pr = typeof number === "number" ? await localReader.pullRequest(number) : null;
  const group = event.merge_group ? object(event.merge_group) : null;
  const headSha = pr?.head.sha ?? (group ? sha(group.head_sha) : sha(process.env.GITHUB_SHA));
  const baseSha = pr?.base.sha ?? (group ? sha(group.base_sha) : headSha);
  // Mutation tasks read base configuration. Read-only validation tests proposed config.
  const configRef = eventName === "pull_request_target" ? baseSha : headSha;
  const loaded = await loadConfig(central, localReader, ref, configRef);
  const config = checkedConfig(loaded.config);
  const identity = await resolveIdentity(
    config,
    { workflowToken: token, appId: core.getInput("app-id"), privateKey },
    owner,
    repo,
    undefined,
    task === "metadata" ? "pull_requests" : task === "labels" ? "issues" : "none",
  );
  core.setSecret(identity.token);
  const github = new GitHubApi(client(identity.token), owner, repo);
  const maintainers = new MaintainerResolver(github, config, identity.mode);
  const guard = new MutationGuard(config, booleanInput("repo-disabled"), booleanInput("dry-run"));
  const context: Context = {
    owner,
    repo,
    event: eventName,
    defaultBranch: repository.defaultBranch,
    baseSha,
    headSha,
    pr,
  };
  const results: CheckResult[] = [];
  if (["metadata", "dco", "research", "unsafe-scope"].includes(task) && !pr && !group)
    throw new Error("Validation task needs a PR or merge group");
  if (task === "metadata" || task === "dco") {
    if (pr) {
      results.push(dcoCheck(await github.pullCommits(pr.number), pr.author.type === "Bot"));
    } else {
      if (eventName !== "merge_group" || !group) throw new Error("Expected a GitHub merge group");
      const source = await github.queuedSourceCommits(
        repository.defaultBranch,
        baseSha,
        headSha,
        group.head_ref,
      );
      core.info("Checking DCO on source PR #" + source.number + " at " + source.head);
      results.push(dcoCheck(source.commits, source.isBot));
    }
  }
  if (task === "metadata") {
    if (!pr) throw new Error("Metadata task needs a PR");
    const files = await github.changedFiles(context);
    results.push(
      titleCheck(pr.title),
      await policyCheck(github, maintainers, config, context, files),
    );
    await updateGuidance(github, pr.number, identity.botLogin, results, guard);
    for (const result of results)
      core.setOutput(result.name, result.findings.length ? "failure" : "success");
  } else if (task === "research") {
    results.push(
      await researchCheck(
        github,
        maintainers,
        config,
        context,
        await github.changedFiles(context),
        new Date(),
        identity.botLogin,
      ),
    );
  } else if (task === "unsafe-scope") {
    results.push(await unsafeCheck(github, config, context, await github.changedFiles(context)));
  } else if (task === "labels") {
    const text = await central.file("config/labels.yml", ref);
    if (text === null) throw new Error("Label configuration is missing");
    const doc = yamlObject(text, "labels.yml");
    const validate = new Ajv({ allErrors: true }).compile(labelsSchema);
    if (!validate(doc)) throw new Error("Invalid label configuration");
    const common = doc.common as LabelDefinition[];
    const areas = doc.areas as Record<string, string[]>;
    const desired = [
      ...common,
      ...(areas[repository.name] ?? []).map((name) => ({
        name: "area/" + name,
        color: "fbca04",
        description: "Work in the " + name + " area",
      })),
    ];
    await syncLabels(github, desired, identity.botLogin, guard);
  }
  const output = summary(results) || "Configuration validated.";
  core.setOutput("summary", output);
  core.info(output);
  for (const notice of [
    ...loaded.notices,
    ...identity.notices,
    ...maintainers.notices,
    ...guard.log,
  ])
    core.info(notice);
  await core.summary
    .addHeading("GIKSN governance")
    .addCodeBlock(output)
    .addRaw("\n")
    .addCodeBlock(guard.log.join("\n") || "No mutations requested.")
    .write();
  if (task !== "metadata" && results.some((r) => r.findings.length))
    core.setFailed("Contribution validation failed. See the job summary.");
}

run().catch((error: unknown) =>
  core.setFailed(error instanceof Error ? error.message : "Governance task failed"),
);
