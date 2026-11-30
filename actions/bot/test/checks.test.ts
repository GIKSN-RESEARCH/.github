import { describe, expect, it } from "vitest";
import { dcoCheck, linkedIssues, policyCheck, section, titleCheck } from "../src/checks.js";
import { MaintainerResolver } from "../src/maintainers.js";
import { config, context, FakeGitHub, signedCommit } from "./fake.js";

describe("title check", () => {
  it.each([
    "docs: explain the workflow",
    "fix(core): handle empty input",
    "feat!: change the wire format",
    "research: compare reducers",
    "rfp: define messages",
  ])("accepts %s", (title) => expect(titleCheck(title).findings).toEqual([]));
  it.each([
    "Update README",
    "revert: a change",
    "rfc: retired proposal type",
    "docs: ",
    "docs: ok\nfix: injected",
    "DOCS: capitals",
    "feat(): bad scope",
    "docs:no space",
  ])("rejects %s", (title) => expect(titleCheck(title).findings).not.toEqual([]));
});
describe("DCO", () => {
  it("accepts a matching sign-off", () => expect(dcoCheck([signedCommit()]).findings).toEqual([]));
  it("S5 refuses an unsigned commit", () => {
    const c = signedCommit();
    c.message = "docs: missing signoff";
    expect(dcoCheck([c]).findings[0]?.code).toBe("signoff");
  });
  it("refuses another author's email", () => {
    const c = signedCommit();
    c.authorEmail = "other@example.test";
    expect(dcoCheck([c]).findings).toHaveLength(1);
  });
  it("checks every non-merge commit", () => {
    const bad = signedCommit();
    bad.message = "unsigned";
    expect(dcoCheck([signedCommit(), bad]).findings).toHaveLength(1);
  });
  it("skips merge commits", () => {
    const c = signedCommit();
    c.parentCount = 2;
    c.message = "Merge";
    expect(dcoCheck([c]).findings).toEqual([]);
  });
  it("does not trust a bot-looking email", () => {
    const c = signedCommit();
    c.message = "unsigned";
    c.author = { login: "robot[bot]", type: "Bot" };
    expect(dcoCheck([c]).findings).toHaveLength(1);
  });
  it("only skips verified bot commits outside a bot PR", () => {
    const c = signedCommit();
    c.message = "unsigned";
    c.author = c.committer = { login: "robot[bot]", type: "Bot" };
    expect(dcoCheck([c]).findings).toHaveLength(1);
    c.verified = true;
    expect(dcoCheck([c]).findings).toEqual([]);
  });
  it("does not pass an empty API result", () =>
    expect(dcoCheck([]).findings[0]?.code).toBe("commits"));
});
describe("testing section parser", () => {
  it("ignores HTML-comment-only text", () =>
    expect(section("## How it was tested\n<!-- ran everything -->", "How it was tested")).toBe(""));
  it("does not accept a heading inside a fenced example", () =>
    expect(section("~~~md\n## How it was tested\nA fake result\n~~~", "How it was tested")).toBe(
      "",
    ));
  it("stops at the next second-level heading", () =>
    expect(
      section(
        "## How it was tested\nRan checks.\n## Why\nUnrelated long text",
        "How it was tested",
      ),
    ).toBe("Ran checks."));
  it("retains nested details and ignores heading case", () =>
    expect(
      section("## HOW IT WAS TESTED\n### Details\nRan checks.", "How it was tested"),
    ).toContain("Ran checks"));
});
describe("linked issues", () => {
  it("handles supported references and canonical URLs", () =>
    expect(
      linkedIssues(
        "Closes #1\nRefs #2\nFixes https://github.com/GIKSN-RESEARCH/ThinkGraph/issues/3",
        "GIKSN-RESEARCH",
        "ThinkGraph",
      ),
    ).toEqual([1, 2, 3]));
  it("ignores commented references and another repo", () =>
    expect(
      linkedIssues(
        "<!-- Closes #1 -->\nRefs https://github.com/other/repo/issues/2",
        "GIKSN-RESEARCH",
        "ThinkGraph",
      ),
    ).toEqual([]));
});
describe("contribution policy", () => {
  async function run(
    options: {
      body?: string;
      files?: { filename: string; status: string; previousFilename?: string }[];
      maintainer?: boolean;
      labels?: string[];
      base?: string;
    } = {},
  ) {
    const api = new FakeGitHub(),
      cfg = config(),
      ctx = context();
    cfg.maintainers.include_repo_admins = false;
    const pr = ctx.pr!;
    if (options.body !== undefined) pr.body = options.body;
    if (options.labels) pr.labels = options.labels;
    if (options.base) pr.base.ref = options.base;
    if (options.maintainer) cfg.maintainers.logins = ["ALICE"];
    cfg.policy.gpu_paths = ["crates/kernels/**", "crates/gpu/**"];
    api.issues.set(1, {
      number: 1,
      body: "",
      title: "Fixture",
      author: pr.author,
      assignees: ["ALICE"],
      isPullRequest: false,
      state: "open",
    });
    const result = await policyCheck(
      api,
      new MaintainerResolver(api, cfg, "actions-token"),
      cfg,
      ctx,
      options.files ?? api.changed,
    );
    return { result, api, cfg, ctx };
  }
  it("accepts an assigned issue with case differences", async () =>
    expect((await run()).result.findings).toEqual([]));
  it("S4 refuses no linked issue", async () =>
    expect(
      (await run({ body: "## How it was tested\nRan all fixture tests." })).result.findings.map(
        (f) => f.code,
      ),
    ).toContain("issue"));
  it("does not count a PR as an issue", async () => {
    const { api, cfg, ctx } = await run();
    api.issues.get(1)!.isPullRequest = true;
    expect(
      (
        await policyCheck(
          api,
          new MaintainerResolver(api, cfg, "actions-token"),
          cfg,
          ctx,
          api.changed,
        )
      ).findings.map((f) => f.code),
    ).toContain("issue");
  });
  it("refuses an issue assigned to someone else", async () => {
    const { api, cfg, ctx } = await run();
    api.issues.get(1)!.assignees = ["bob"];
    expect(
      (
        await policyCheck(
          api,
          new MaintainerResolver(api, cfg, "actions-token"),
          cfg,
          ctx,
          api.changed,
        )
      ).findings.map((f) => f.code),
    ).toContain("issue");
  });
  it("requires actual testing content", async () =>
    expect(
      (
        await run({ body: "## How it was tested\n<!-- placeholder -->\nRefs #1" })
      ).result.findings.map((f) => f.code),
    ).toContain("testing"));
  it("small-fix exempts only issue linking", async () => {
    const result = (await run({ body: "## How it was tested\n", labels: ["small-fix"] })).result;
    expect(result.findings.map((f) => f.code)).toEqual(["testing"]);
  });
  it("S6 requires GPU results", async () =>
    expect(
      (
        await run({ files: [{ filename: "crates/kernels/src/lib.rs", status: "modified" }] })
      ).result.findings.map((f) => f.code),
    ).toContain("gpu"));
  it("accepts GPU evidence", async () =>
    expect(
      (
        await run({
          body: "## How it was tested\nRan all fixture tests.\nRefs #1\n## GPU results\nNVIDIA T4, driver recorded, all GPU tests passed.",
          files: [{ filename: "crates/kernels/src/lib.rs", status: "modified" }],
        })
      ).result.findings,
    ).toEqual([]));
  it("checks the previous path of a renamed GPU file", async () =>
    expect(
      (
        await run({
          files: [
            {
              filename: "crates/core/moved.rs",
              previousFilename: "crates/gpu/old.rs",
              status: "renamed",
            },
          ],
        })
      ).result.findings.map((f) => f.code),
    ).toContain("gpu"));
  it("documentation changes are not GPU execution changes", async () =>
    expect(
      (await run({ files: [{ filename: "crates/gpu/README.md", status: "modified" }] })).result
        .findings,
    ).toEqual([]));
  it("enforces the default branch even for an issue exemption", async () =>
    expect(
      (await run({ base: "other", maintainer: true })).result.findings.map((f) => f.code),
    ).toContain("base"));
  it("limits central bootstrap to approved paths and time", async () => {
    const { api, cfg, ctx } = await run({ maintainer: true });
    cfg.policy.maintainer_issue_exemption = "bootstrap";
    cfg.bootstrap = [
      {
        author: "alice",
        branch: ctx.pr!.head.ref,
        expires_at: "2026-12-14T00:00:00Z",
        paths: ["docs/**"],
        reason: "Approved fixture",
      },
    ];
    ctx.pr!.body = "## How it was tested\nRan all fixture checks.";
    const resolver = new MaintainerResolver(api, cfg, "actions-token");
    const now = new Date("2026-11-30T00:00:00Z");
    expect(
      (
        await policyCheck(
          api,
          resolver,
          cfg,
          ctx,
          [{ filename: "docs/a.md", status: "added" }],
          now,
        )
      ).findings,
    ).toEqual([]);
    expect(
      (
        await policyCheck(
          api,
          resolver,
          cfg,
          ctx,
          [{ filename: "src/unrelated.ts", status: "added" }],
          now,
        )
      ).findings.map((f) => f.code),
    ).toContain("issue");
    expect(
      (
        await policyCheck(
          api,
          resolver,
          cfg,
          ctx,
          [{ filename: "docs/a.md", status: "added" }],
          new Date("2026-12-15T00:00:00Z"),
        )
      ).findings.map((f) => f.code),
    ).toContain("issue");
  });
});
