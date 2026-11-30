import { describe, expect, it } from "vitest";
import { dcoCheck, policyCheck, titleCheck } from "../src/checks.js";
import { MaintainerResolver } from "../src/maintainers.js";
import { MutationGuard } from "../src/guard.js";
import { GUIDANCE_MARKER, labelPlan, syncLabels, updateGuidance } from "../src/mutations.js";
import { config, context, FakeGitHub } from "./fake.js";

describe("sticky guidance", () => {
  it("S4 and S19 create one comment, then update and resolve it in place", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    c.dry_run = false;
    c.maintainers.include_repo_admins = false;
    ctx.pr!.body = "## How it was tested\nRan the full fixture suite.";
    const resolver = new MaintainerResolver(api, c, "actions-token");
    const assess = async () => [
      dcoCheck(api.commits),
      titleCheck(ctx.pr!.title),
      await policyCheck(api, resolver, c, ctx, api.changed),
    ];
    await updateGuidance(
      api,
      101,
      "github-actions[bot]",
      await assess(),
      new MutationGuard(c, false),
    );
    await updateGuidance(
      api,
      101,
      "github-actions[bot]",
      await assess(),
      new MutationGuard(c, false),
    );
    expect(api.commentList).toHaveLength(1);
    expect(api.commentList[0]?.body).toContain("assigned to you");
    expect(api.writes.filter((w) => w.operation === "createComment")).toHaveLength(1);
    api.issues.set(1, {
      number: 1,
      title: "Work",
      body: "",
      author: ctx.pr!.author,
      assignees: ["alice"],
      isPullRequest: false,
      state: "open",
    });
    ctx.pr!.body += "\nRefs #1";
    await updateGuidance(
      api,
      101,
      "github-actions[bot]",
      await assess(),
      new MutationGuard(c, false),
    );
    expect(api.commentList[0]?.body).toContain("All contribution checks pass");
    expect(api.writes.filter((w) => w.operation === "updateComment")).toHaveLength(1);
  });
  it("does not edit a contributor's forged marker or another bot's comment", async () => {
    const api = new FakeGitHub(),
      c = config();
    c.dry_run = false;
    api.commentList.push({
      id: 10,
      body: GUIDANCE_MARKER + "\nHuman text",
      author: { login: "alice", type: "User" },
      createdAt: "2026-11-30T00:00:00Z",
    });
    api.commentList.push({
      id: 11,
      body: GUIDANCE_MARKER + "\nOther bot",
      author: { login: "other[bot]", type: "Bot" },
      createdAt: "2026-11-30T00:00:00Z",
    });
    await updateGuidance(api, 101, "github-actions[bot]", [], new MutationGuard(c, false));
    expect(api.commentList[0]?.body).toContain("Human text");
    expect(api.commentList[1]?.body).toContain("Other bot");
    expect(api.writes.map((w) => w.operation)).toEqual(["createComment"]);
  });
  it("S5 guidance names unsigned commits", async () => {
    const api = new FakeGitHub(),
      c = config();
    c.dry_run = false;
    api.commits[0]!.message = "unsigned";
    await updateGuidance(
      api,
      101,
      "github-actions[bot]",
      [dcoCheck(api.commits)],
      new MutationGuard(c, false),
    );
    expect(api.commentList[0]?.body).toContain("git commit -s");
  });
});
describe("label definitions", () => {
  const research = { name: "research", color: "1d76db", description: "Research note" };
  it("S14 reports a missing definition, restores it, then resolves drift", async () => {
    const api = new FakeGitHub(),
      c = config();
    c.dry_run = false;
    const first = await syncLabels(
      api,
      [research],
      "github-actions[bot]",
      new MutationGuard(c, false),
    );
    expect(first.create).toEqual([research]);
    expect(api.labelList).toEqual([research]);
    expect([...api.issues.values()][0]?.body).toContain("Missing definition: research");
    await syncLabels(api, [research], "github-actions[bot]", new MutationGuard(c, false));
    expect([...api.issues.values()][0]?.state).toBe("closed");
    expect(api.writes.filter((w) => w.operation === "createIssue")).toHaveLength(1);
    expect(api.writes.filter((w) => w.operation === "createLabel")).toHaveLength(1);
  });
  it("updates definition colors and descriptions without changing applied labels", async () => {
    const api = new FakeGitHub(),
      c = config();
    c.dry_run = false;
    api.labelList.push({ ...research, color: "ffffff" });
    await syncLabels(api, [research], "github-actions[bot]", new MutationGuard(c, false));
    expect(api.writes.map((w) => w.operation)).toEqual(["createIssue", "updateLabel"]);
    expect(api.labelList[0]).toEqual(research);
  });
  it("preserves extra definitions for manual review", () => {
    const plan = labelPlan([{ name: "kept", color: "ffffff", description: "" }], []);
    expect(plan.extra).toEqual(["kept"]);
    expect(plan).not.toHaveProperty("delete");
  });
  it("rejects duplicate configured label names", () =>
    expect(() => labelPlan([], [research, { ...research, name: "RESEARCH" }])).toThrow());
  it("dry-run leaves all remote state untouched", async () => {
    const api = new FakeGitHub();
    await syncLabels(api, [research], "github-actions[bot]", new MutationGuard(config(), false));
    expect(api.writes).toEqual([]);
    expect(api.labelList).toEqual([]);
    expect(api.issues.size).toBe(0);
  });
  it("the cap includes the drift report", async () => {
    const api = new FakeGitHub(),
      c = config();
    c.dry_run = false;
    c.policy.max_mutations_per_run = 1;
    await syncLabels(api, [research], "github-actions[bot]", new MutationGuard(c, false));
    expect(api.writes.map((w) => w.operation)).toEqual(["createIssue"]);
  });
});
