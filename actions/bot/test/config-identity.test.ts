import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { checkedConfig, loadConfig, mergeConfig, yamlObject } from "../src/config.js";
import { resolveIdentity } from "../src/identity.js";
import { MaintainerResolver } from "../src/maintainers.js";
import { MutationGuard } from "../src/guard.js";
import { config, FakeGitHub } from "./fake.js";

describe("configuration", () => {
  it("validates the published defaults", () =>
    expect(config().identity.mode).toBe("actions-token"));
  it("rejects duplicate YAML keys", () =>
    expect(() => yamlObject("enabled: true\nenabled: false", "test")).toThrow());
  it("rejects non-mappings", () => expect(() => yamlObject("- a\n- b", "test")).toThrow());
  it("rejects aliases", () => expect(() => yamlObject("a: &x [1, 2]\nb: *x", "test")).toThrow());
  it("merges nested overrides without modifying the defaults", () => {
    const base = { a: { b: 1, c: [1] } };
    expect(mergeConfig(base, { a: { c: [2] } })).toEqual({ a: { b: 1, c: [2] } });
    expect(base.a.c).toEqual([1]);
  });
  it("blocks prototype keys", () =>
    expect(() => mergeConfig({}, JSON.parse('{"__proto__":{"polluted":true}}'))).toThrow());
  it("rejects unknown fields", () =>
    expect(() => checkedConfig({ ...config(), typo: true })).toThrow());
  it("rejects a mutation cap above 50", () => {
    const c = config();
    c.policy.max_mutations_per_run = 51;
    expect(() => checkedConfig(c)).toThrow();
  });
  it("rejects warning after release", () => {
    const c = config();
    c.claims.release_after_days = 6;
    expect(() => checkedConfig(c)).toThrow();
  });
  it("rejects an invalid timezone", () => {
    const c = config();
    c.timezone = "Unknown/Zone";
    expect(() => checkedConfig(c)).toThrow();
  });
  it("fails closed if central config is unavailable", async () => {
    const api = new FakeGitHub();
    await expect(loadConfig(api, api, "a".repeat(40), "b".repeat(40))).rejects.toThrow(
      "unavailable",
    );
    expect(api.writes).toEqual([]);
  });
  it("requires an immutable central revision", async () => {
    const api = new FakeGitHub();
    await expect(loadConfig(api, api, "main", "b".repeat(40))).rejects.toThrow("immutable");
  });
  it("loads the managed repo and validates its proposed override", async () => {
    const central = new FakeGitHub(),
      local = new FakeGitHub();
    central.files.set("config/defaults.yml", readFileSync("config/defaults.yml", "utf8"));
    central.files.set("config/repos.yml", readFileSync("config/repos.yml", "utf8"));
    local.files.set(
      ".github/giksn.yml",
      "version: 1\nprofile: rust\npolicy:\n  gpu_paths: [crates/kernels/**]\n",
    );
    const loaded = await loadConfig(central, local, "a".repeat(40), "b".repeat(40));
    expect(loaded.config.policy.gpu_paths).toEqual(["crates/kernels/**"]);
    expect(local.reads).toContain("b".repeat(40) + ":.github/giksn.yml");
  });
  it("does not invent a local config", async () => {
    const central = new FakeGitHub(),
      local = new FakeGitHub();
    central.files.set("config/defaults.yml", readFileSync("config/defaults.yml", "utf8"));
    central.files.set("config/repos.yml", readFileSync("config/repos.yml", "utf8"));
    await expect(loadConfig(central, local, "a".repeat(40), "b".repeat(40))).rejects.toThrow(
      "missing",
    );
  });
});
describe("identity and maintainer resolution", () => {
  it("S21 works without an App", async () => {
    const id = await resolveIdentity(
      config(),
      { workflowToken: "fixture-token", appId: "", privateKey: "" },
      "GIKSN-RESEARCH",
      "bot-sandbox",
    );
    expect(id.mode).toBe("actions-token");
  });
  it("forced interim mode ignores App credentials without minting", async () => {
    const mint = vi.fn().mockRejectedValue(new Error("must not mint"));
    const id = await resolveIdentity(
      config(),
      { workflowToken: "fixture-token", appId: "1", privateKey: "fixture-key" },
      "GIKSN-RESEARCH",
      "bot-sandbox",
      mint,
    );
    expect(id.mode).toBe("actions-token");
    expect(mint).not.toHaveBeenCalled();
  });
  it.each(["issues", "pull_requests", "none"] as const)(
    "App mode scopes its repository token to %s",
    async (writeTarget) => {
      const c = config();
      c.identity.mode = "auto";
      const mint = vi.fn().mockResolvedValue({ token: "fixture-installation", slug: "giksn-bot" });
      const id = await resolveIdentity(
        c,
        { workflowToken: "fixture-token", appId: "1", privateKey: "fixture-key" },
        "GIKSN-RESEARCH",
        "bot-sandbox",
        mint,
        writeTarget,
      );
      expect(id.mode).toBe("app");
      expect(id.botLogin).toBe("giksn-bot[bot]");
      expect(mint.mock.calls[0]?.[4]).toEqual({
        contents: "read",
        metadata: "read",
        pull_requests: writeTarget === "pull_requests" ? "write" : "read",
        issues: writeTarget === "issues" ? "write" : "read",
      });
    },
  );
  it("does not silently downgrade an invalid configured App", async () => {
    const c = config();
    c.identity.mode = "auto";
    await expect(
      resolveIdentity(
        c,
        { workflowToken: "fixture-token", appId: "1", privateKey: "" },
        "GIKSN-RESEARCH",
        "bot-sandbox",
      ),
    ).rejects.toThrow("private key");
  });
  it("propagates App authentication failure before mutation", async () => {
    const c = config();
    c.identity.mode = "auto";
    const mint = vi.fn().mockRejectedValue(new Error("authentication failed"));
    await expect(
      resolveIdentity(
        c,
        { workflowToken: "fixture-token", appId: "1", privateKey: "fixture-key" },
        "GIKSN-RESEARCH",
        "bot-sandbox",
        mint,
      ),
    ).rejects.toThrow("authentication failed");
  });
  it("matches configured maintainers without case sensitivity", async () =>
    expect(
      await new MaintainerResolver(new FakeGitHub(), config(), "actions-token").isMaintainer(
        "sIDDHARTHmANJUL",
      ),
    ).toBe(true));
  it("checks admin or maintain permission live on each call", async () => {
    const api = new FakeGitHub(),
      resolver = new MaintainerResolver(api, config(), "actions-token");
    api.permissions.set("bob", "maintain");
    expect(await resolver.isMaintainer("bob")).toBe(true);
    api.permissions.set("bob", "read");
    expect(await resolver.isMaintainer("bob")).toBe(false);
    expect(api.reads.filter((r) => r === "permission:bob")).toHaveLength(2);
  });
  it("S23 falls back to config with a notice when team mode lacks the App", async () => {
    const c = config();
    c.maintainers.source = "team";
    const resolver = new MaintainerResolver(new FakeGitHub(), c, "actions-token");
    expect(await resolver.isMaintainer("SiddharthManjul")).toBe(true);
    expect(resolver.notices).toHaveLength(1);
  });
  it("team mode with the App does not let an admin bypass missing team membership", async () => {
    const api = new FakeGitHub(),
      c = config();
    c.maintainers.source = "team";
    api.permissions.set("bob", "admin");
    const resolver = new MaintainerResolver(api, c, "app");
    expect(await resolver.isMaintainer("bob")).toBe(false);
    api.members.add("bob");
    expect(await resolver.isMaintainer("bob")).toBe(true);
  });
});
describe("mutation guard", () => {
  it.each(["disabled", "repo-disabled", "dry-run", "forced-dry-run"])(
    "S16 blocks mutation in %s mode",
    async (mode) => {
      const c = config();
      c.dry_run = mode === "dry-run";
      c.enabled = mode !== "disabled";
      const guard = new MutationGuard(c, mode === "repo-disabled", mode === "forced-dry-run"),
        mutate = vi.fn();
      await guard.run("fixture", mutate);
      expect(mutate).not.toHaveBeenCalled();
      expect(guard.log.length).toBe(1);
    },
  );
  it("enforces the cap across all mutation types", async () => {
    const c = config();
    c.dry_run = false;
    c.policy.max_mutations_per_run = 1;
    const guard = new MutationGuard(c, false),
      mutate = vi.fn();
    expect(await guard.run("first", mutate)).toBe("applied");
    expect(await guard.run("second", mutate)).toBe("cap");
    expect(mutate).toHaveBeenCalledTimes(1);
  });
  it("does not count an unsuccessful write as applied", async () => {
    const c = config();
    c.dry_run = false;
    const guard = new MutationGuard(c, false);
    await expect(
      guard.run("broken", () => Promise.reject(new Error("API failure"))),
    ).rejects.toThrow();
    expect(guard.applied).toBe(0);
  });
});
