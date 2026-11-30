import { describe, expect, it } from "vitest";
import { researchCheck, designDigest } from "../src/research.js";
import { unsafeCheck, rustCode } from "../src/unsafe.js";
import { MaintainerResolver } from "../src/maintainers.js";
import { config, context, FakeGitHub } from "./fake.js";

function rfp(status = "Draft", reason = ""): string {
  return (
    "# RFP 0001: Fixture\n\n- Status: " +
    status +
    "\n- Author: @alice\n- Created: 2026-11-30\n- Discussion: https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/101\n- Decision: " +
    reason +
    "\n\n## Summary\nA design.\n## Motivation\nA reason.\n## Design\nThe contract.\n## Alternatives\nOther choices.\n## How it will be verified\nFixture tests.\n## Open questions\nNone.\n"
  );
}
describe("research validation", () => {
  it("exempts exact template paths and their experiment subtree", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    api.files.set("rfps/0000-template.md", "Placeholders");
    api.files.set("research/experiments/0000-template/results.json", "{}");
    const files = [...api.files.keys()].map((filename) => ({ filename, status: "added" }));
    expect(
      (await researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, files))
        .findings,
    ).toEqual([]);
  });
  it("does not exempt a file merely beginning with the template name", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    api.files.set("rfps/0000-template-actual.md", "No sections");
    expect(
      (
        await researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
          { filename: "rfps/0000-template-actual.md", status: "added" },
        ])
      ).findings.length,
    ).toBeGreaterThan(0);
  });
  it("requires a numbered note with populated sections and sources", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    const path = "research/notes/0001-fixture.md";
    api.files.set(
      path,
      "## Question\nWhat works?\n## Findings\nA measurement.\n## Sources\nhttps://example.test/paper\n## What this means for us\nA design choice.\n",
    );
    const check = () =>
      researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
        { filename: path, status: "added" },
      ]);
    expect((await check()).findings).toEqual([]);
    api.files.set(path, api.files.get(path)!.replace("https://example.test/paper", "Unsourced"));
    expect((await check()).findings.map((f) => f.code)).toContain("sources");
  });
  it("refuses invalid numbering instead of skipping the file", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    expect(
      (
        await researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
          { filename: "research/notes/unnumbered.md", status: "added" },
        ])
      ).findings[0]?.code,
    ).toBe("numbering");
  });
  it("S13 refuses Accepted without a Decision line", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    api.files.set("rfps/0001-fixture.md", rfp("Accepted"));
    const result = await researchCheck(
      api,
      new MaintainerResolver(api, c, "actions-token"),
      c,
      ctx,
      [{ filename: "rfps/0001-fixture.md", status: "added" }],
    );
    expect(result.findings.map((f) => f.code)).toContain("rfp-decision");
  });
  it("accepts draft RFPs without a decision record", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    api.files.set("rfps/0001-fixture.md", rfp());
    expect(
      (
        await researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
          { filename: "rfps/0001-fixture.md", status: "added" },
        ])
      ).findings,
    ).toEqual([]);
  });
  it("binds acceptance to the design and an elapsed FCP", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    const source = rfp("Accepted", "The fixture is correct"),
      path = "rfps/0001-fixture.md";
    api.files.set(path, source);
    api.commentList.push({
      id: 2,
      author: { login: "SiddharthManjul", type: "User" },
      createdAt: "2026-11-21T00:00:00Z",
      body: "/fcp",
    });
    api.commentList.push({
      id: 1,
      author: { login: "SiddharthManjul", type: "User" },
      createdAt: "2026-11-29T00:00:00Z",
      body:
        "<!-- giksn:rfp-decision " +
        JSON.stringify({
          status: "Accepted",
          reason: "The fixture is correct",
          design_sha256: designDigest(source),
          fcp_ends_at: "2026-11-28T00:00:00Z",
          fcp_comment_id: 2,
        }) +
        " -->",
    });
    const check = () =>
      researchCheck(
        api,
        new MaintainerResolver(api, c, "actions-token"),
        c,
        ctx,
        [{ filename: path, status: "modified" }],
        new Date("2026-11-30T00:00:00Z"),
      );
    expect((await check()).findings).toEqual([]);
    api.commentList.find((c) => c.id === 2)!.createdAt = "2026-11-27T00:00:00Z";
    expect((await check()).findings.map((f) => f.code)).toContain("rfp-record");
    api.commentList.find((c) => c.id === 2)!.createdAt = "2026-11-21T00:00:00Z";
    api.commentList.find((c) => c.id === 2)!.updatedAt = "2026-11-27T00:00:00Z";
    expect((await check()).findings.map((f) => f.code)).toContain("rfp-record");
    delete api.commentList.find((c) => c.id === 2)!.updatedAt;
    api.files.set(path, source.replace("The contract.", "A different contract."));
    expect((await check()).findings.map((f) => f.code)).toContain("rfp-record");
  });
  it("does not accept a forged decision from a contributor", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    const source = rfp("Accepted", "Looks fine");
    api.files.set("rfps/0001-fixture.md", source);
    api.commentList.push({
      id: 1,
      author: { login: "alice", type: "User" },
      createdAt: "2026-11-29T00:00:00Z",
      body:
        "<!-- giksn:rfp-decision " +
        JSON.stringify({
          status: "Accepted",
          reason: "Looks fine",
          design_sha256: designDigest(source),
          fcp_ends_at: "2026-11-28T00:00:00Z",
          fcp_comment_id: 2,
        }) +
        " -->",
    });
    expect(
      (
        await researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
          { filename: "rfps/0001-fixture.md", status: "modified" },
        ])
      ).findings.map((f) => f.code),
    ).toContain("rfp-record");
  });
  it("ignores only status and decision metadata when binding the design", () => {
    expect(designDigest(rfp("Accepted", "Reason"))).toBe(designDigest(rfp()));
    expect(designDigest(rfp().replace("A design.", "Another design."))).not.toBe(
      designDigest(rfp()),
    );
  });
  it("validates a complete reproducible experiment", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context(),
      base = "research/experiments/0001-fixture/";
    api.files.set(
      base + "README.md",
      "## Question\nA question.\n## Method\nA method.\n## Result\nA result.\n## What it means\nA conclusion.\n## How to rerun\nRun script.py.\n",
    );
    api.files.set(
      base + "results.json",
      JSON.stringify({ experiment: "0001-fixture", metrics: {}, runs: [] }),
    );
    api.files.set(base + "env.txt", "os: Linux\nrustc: 1.85.0\nhardware: CPU\n");
    api.files.set(base + "script.py", "print('fixture')");
    const check = () =>
      researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
        { filename: base + "README.md", status: "added" },
      ]);
    expect((await check()).findings).toEqual([]);
    api.files.set(base + "env.txt", "os:\nrustc: 1.85.0\nhardware: CPU\n");
    expect((await check()).findings.map((f) => f.code)).toContain("environment");
    api.files.set(base + "results.json", '{"experiment":"wrong","metrics":{},"runs":[]}');
    expect((await check()).findings.map((f) => f.code)).toContain("results");
  });
  it("requires every experiment companion file", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    const result = await researchCheck(
      api,
      new MaintainerResolver(api, c, "actions-token"),
      c,
      ctx,
      [{ filename: "research/experiments/0002-empty/README.md", status: "added" }],
    );
    expect(result.findings[0]?.code).toBe("experiment-files");
  });
});
describe("unsafe scope", () => {
  it.each([
    "// unsafe { ignored() }\nfn safe() {}",
    "/* outer /* nested unsafe {} */ still unsafe */ fn safe() {}",
    'const TEXT: &str = r###"unsafe { text }"###;',
    'const TEXT: &str = "escaped \\" unsafe text";',
    "fn lifetimes<'a>(x: &'a str) -> &'a str { x }",
    "let r#unsafe = 1;",
  ])("does not interpret literals or comments as unsafe code", (source) =>
    expect(rustCode(source)).not.toMatch(/\bunsafe\b/),
  );
  it("preserves unsafe tokens after Unicode comments and raw strings", () =>
    expect(
      rustCode('// café safe text\nlet x = r#"unsafe text"#;\nunsafe { operation() }'),
    ).toContain("unsafe"));
  it("refuses unsafe outside the allowlisted crates", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    c.profile = "automation";
    api.files.set("crates/core/src/lib.rs", "unsafe { operation() }");
    expect(
      (await unsafeCheck(api, c, ctx, [{ filename: "crates/core/src/lib.rs", status: "added" }]))
        .findings[0]?.code,
    ).toBe("unsafe-scope");
  });
  it("permits a configured GPU crate without allowing lint suppression", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    c.profile = "automation";
    c.unsafe.allowed_crates = ["kernels"];
    const path = "crates/kernels/src/lib.rs";
    api.files.set(path, "// SAFETY: fixture\nunsafe { operation() }");
    expect(
      (await unsafeCheck(api, c, ctx, [{ filename: path, status: "added" }])).findings,
    ).toEqual([]);
    api.files.set(path, "#![allow(clippy::undocumented_unsafe_blocks)]\nunsafe { operation() }");
    expect(
      (await unsafeCheck(api, c, ctx, [{ filename: path, status: "modified" }])).findings[0]?.code,
    ).toBe("unsafe-comment-lint");
  });
  it("requires non-overridable workspace lints and inheritance", async () => {
    const api = new FakeGitHub(),
      c = config(),
      ctx = context();
    api.files.set(
      "Cargo.toml",
      '[workspace.lints.rust]\nunsafe_code = "forbid"\n[workspace.lints.clippy]\nundocumented_unsafe_blocks = "deny"\n',
    );
    api.files.set("crates/core/Cargo.toml", "[lints]\nworkspace = true\n");
    expect((await unsafeCheck(api, c, ctx, [])).findings).toEqual([]);
    api.files.set("crates/core/Cargo.toml", '[lints.rust]\nunsafe_code = "allow"\n');
    expect((await unsafeCheck(api, c, ctx, [])).findings[0]?.code).toBe("crate-unsafe");
    api.files.set("Cargo.toml", '[workspace.lints.rust]\nunsafe_code = "deny"\n');
    expect((await unsafeCheck(api, c, ctx, [])).findings.map((f) => f.code)).toContain(
      "workspace-unsafe",
    );
  });
});

it("refuses manifest suppression in an allowed unsafe crate", async () => {
  const api = new FakeGitHub(),
    c = config(),
    ctx = context();
  c.unsafe.allowed_crates = ["kernels"];
  api.files.set(
    "Cargo.toml",
    '[workspace.lints.rust]\nunsafe_code = "forbid"\n[workspace.lints.clippy]\nundocumented_unsafe_blocks = "deny"\n',
  );
  api.files.set(
    "crates/kernels/Cargo.toml",
    '[lints.rust]\nunsafe_code = "allow"\n[lints.clippy]\nundocumented_unsafe_blocks = "allow"\n',
  );
  expect((await unsafeCheck(api, c, ctx, [])).findings.map((f) => f.code)).toContain(
    "crate-unsafe-comments",
  );
});

it("binds status-like and decision-like design bullets to the digest", () => {
  const first = rfp().replace("The contract.", "- Decision: contract one");
  const second = first.replace("contract one", "contract two");
  expect(designDigest(first)).not.toBe(designDigest(second));
});

it("refuses duplicate RFP status metadata", async () => {
  const api = new FakeGitHub(),
    c = config(),
    ctx = context();
  api.files.set(
    "rfps/0001-fixture.md",
    rfp().replace("- Status: Draft", "- Status: Draft\n- Status: Accepted"),
  );
  expect(
    (
      await researchCheck(api, new MaintainerResolver(api, c, "actions-token"), c, ctx, [
        { filename: "rfps/0001-fixture.md", status: "added" },
      ])
    ).findings.map((f) => f.code),
  ).toContain("rfp-status");
});

it("requires proposals in the canonical RFP directory and permits moving old records", async () => {
  const api = new FakeGitHub(),
    c = config(),
    ctx = context();
  const oldPath = "rfcs/0001-fixture.md";
  const newPath = "rfps/0001-fixture.md";
  api.files.set(newPath, rfp());
  const resolver = new MaintainerResolver(api, c, "actions-token");
  const wrong = await researchCheck(api, resolver, c, ctx, [
    { filename: oldPath, status: "added" },
  ]);
  expect(wrong.findings.map((f) => f.code)).toContain("proposal-location");
  const moved = await researchCheck(api, resolver, c, ctx, [
    { filename: oldPath, status: "removed" },
    { filename: newPath, previousFilename: oldPath, status: "renamed" },
  ]);
  expect(moved.findings).toEqual([]);
});
