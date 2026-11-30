import type { CheckResult, GitHub, LabelDefinition } from "./types.js";
import { MutationGuard } from "./guard.js";

export const GUIDANCE_MARKER = "<!-- giksn:guidance -->";
export const LABEL_DRIFT_MARKER = "<!-- giksn:drift:labels -->";

export function guidanceBody(results: CheckResult[]): string {
  const failed = results.flatMap((r) =>
    r.findings.map((f) => ({ name: r.name, message: f.message })),
  );
  if (!failed.length)
    return (
      GUIDANCE_MARKER +
      "\nAll contribution checks pass. A maintainer will review this within 3 working days."
    );
  return (
    GUIDANCE_MARKER +
    "\n### Before this can be reviewed\n\n" +
    failed.map((f) => "- [ ] **" + f.name + ":** " + f.message).join("\n") +
    "\n\nThis comment is updated in place. See CONTRIBUTING.md for the policy."
  );
}

export async function updateGuidance(
  github: GitHub,
  number: number,
  botLogin: string,
  results: CheckResult[],
  guard: MutationGuard,
): Promise<void> {
  const body = guidanceBody(results);
  const comments = await github.comments(number);
  const owned = comments.find(
    (c) =>
      c.author.type === "Bot" &&
      c.author.login.toLowerCase() === botLogin.toLowerCase() &&
      c.body.startsWith(GUIDANCE_MARKER),
  );
  if (owned?.body === body) return;
  if (owned)
    await guard.run("update contribution guidance", () => github.updateComment(owned.id, body));
  else await guard.run("create contribution guidance", () => github.createComment(number, body));
}

export interface LabelPlan {
  create: LabelDefinition[];
  update: { current: string; label: LabelDefinition }[];
  extra: string[];
}
export function labelPlan(current: LabelDefinition[], desired: LabelDefinition[]): LabelPlan {
  if (new Set(desired.map((l) => l.name.toLowerCase())).size !== desired.length)
    throw new Error("Duplicate configured label name");
  const plan: LabelPlan = { create: [], update: [], extra: [] };
  const lookup = new Map(current.map((l) => [l.name.toLowerCase(), l]));
  for (const label of desired) {
    if (!/^[0-9a-f]{6}$/i.test(label.color)) throw new Error("Invalid configured label color");
    const actual = lookup.get(label.name.toLowerCase());
    if (!actual) plan.create.push(label);
    else if (
      actual.name !== label.name ||
      actual.color.toLowerCase() !== label.color.toLowerCase() ||
      actual.description !== label.description
    )
      plan.update.push({ current: actual.name, label });
    lookup.delete(label.name.toLowerCase());
  }
  plan.extra = [...lookup.values()].map((l) => l.name).sort();
  return plan;
}

export async function syncLabels(
  github: GitHub,
  desired: LabelDefinition[],
  botLogin: string,
  guard: MutationGuard,
): Promise<LabelPlan> {
  const plan = labelPlan(await github.labels(), desired);
  const issue = (await github.openIssues()).find(
    (i) =>
      i.author.type === "Bot" &&
      i.author.login.toLowerCase() === botLogin.toLowerCase() &&
      i.body.startsWith(LABEL_DRIFT_MARKER),
  );
  const differences = [
    ...plan.create.map((l) => "- Missing definition: " + l.name),
    ...plan.update.map((l) => "- Definition differs: " + l.label.name),
    ...plan.extra.map((l) => "- Extra definition preserved for maintainer review: " + l),
  ];
  if (differences.length) {
    const body =
      LABEL_DRIFT_MARKER +
      "\n## Label definition drift\n\n" +
      differences.join("\n") +
      "\n\nOnly definitions are synced. Labels applied to issues and pull requests are never changed. Extra definitions are preserved.";
    if (issue && issue.body !== body)
      await guard.run("update label drift issue", () => github.updateIssue(issue.number, body));
    else if (!issue)
      await guard.run("open label drift issue", () =>
        github.createIssue("Governance drift: label definitions", body),
      );
  } else if (issue) {
    await guard.run("resolve label drift issue", () =>
      github.updateIssue(
        issue.number,
        LABEL_DRIFT_MARKER +
          "\nLabel definitions match the reviewed config. No issue or PR labels were changed.",
        true,
      ),
    );
  }
  for (const label of plan.create)
    await guard.run("create label definition " + label.name, () => github.createLabel(label));
  for (const item of plan.update)
    await guard.run("update label definition " + item.label.name, () =>
      github.updateLabel(item.current, item.label),
    );
  return plan;
}
