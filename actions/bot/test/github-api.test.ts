import { Octokit } from "@octokit/rest";
import { describe, expect, it } from "vitest";
import { GitHubApi } from "../src/github.js";

function response(data: unknown, status = 200, link = "") {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", ...(link ? { link } : {}) },
  });
}
function commit(sha: string) {
  return {
    sha,
    commit: {
      message: "docs: fixture\n\nSigned-off-by: Alice <alice@example.test>",
      author: { email: "alice@example.test" },
      verification: { verified: true },
    },
    author: { login: "alice", type: "User" },
    committer: { login: "alice", type: "User" },
    parents: [{ sha: "a".repeat(40) }],
  };
}
function api(handler: (url: string, method: string, body: string) => Response): GitHubApi {
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) =>
    handler(String(input), init?.method ?? "GET", String(init?.body ?? ""))) as typeof fetch;
  return new GitHubApi(
    new Octokit({ auth: "fixture-token", request: { fetch: fetcher } }),
    "GIKSN-RESEARCH",
    "bot-sandbox",
  );
}
describe("GitHub API integration contract", () => {
  it("fully paginates label definitions", async () => {
    const calls: string[] = [];
    const port = api((url) => {
      calls.push(url);
      return url.includes("page=2")
        ? response([{ name: "second", color: "ffffff", description: null }])
        : response(
            [{ name: "first", color: "000000", description: "" }],
            200,
            '<https://api.github.com/repos/GIKSN-RESEARCH/bot-sandbox/labels?per_page=100&page=2>; rel="next"',
          );
    });
    expect((await port.labels()).map((l) => l.name)).toEqual(["first", "second"]);
    expect(calls).toHaveLength(2);
  });
  it("fully paginates merge-group commits", async () => {
    const port = api((url) =>
      response({
        total_commits: 2,
        commits: [commit(url.includes("page=2") ? "b".repeat(40) : "a".repeat(40))],
      }),
    );
    expect((await port.compareCommits("a".repeat(40), "b".repeat(40))).map((c) => c.sha)).toEqual([
      "a".repeat(40),
      "b".repeat(40),
    ]);
  });
  it("refuses partial comparison results", async () => {
    const port = api(() => response({ total_commits: 2, commits: [] }));
    await expect(port.compareCommits("a".repeat(40), "b".repeat(40))).rejects.toThrow("Incomplete");
  });
  it("does not treat a permission error as a missing file", async () => {
    const port = api(() => response({ message: "Resource not accessible by integration" }, 403));
    await expect(port.file("README.md", "a".repeat(40))).rejects.toThrow();
  });
  it("treats only a 404 file response as absent", async () => {
    const port = api(() => response({ message: "Not Found" }, 404));
    expect(await port.file("missing.md", "a".repeat(40))).toBeNull();
  });
  it("refuses a truncated tree", async () => {
    const port = api(() => response({ tree: [], truncated: true }));
    await expect(port.tree("a".repeat(40))).rejects.toThrow("truncated");
  });
  it("uses definition endpoints and never applies issue labels", async () => {
    const requests: { url: string; method: string; body: string }[] = [];
    const port = api((url, method, body) => {
      requests.push({ url, method, body });
      return response({});
    });
    await port.createLabel({ name: "research", color: "1d76db", description: "Research note" });
    await port.updateLabel("research", {
      name: "research",
      color: "ffffff",
      description: "Updated",
    });
    expect(requests.map((r) => r.method)).toEqual(["POST", "PATCH"]);
    expect(requests.every((r) => r.url.includes("/labels"))).toBe(true);
    expect(requests.every((r) => !/\/issues\/\d+\/labels/.test(r.url))).toBe(true);
  });
});

describe("single-PR squash queue DCO", () => {
  const base = "a".repeat(40),
    group = "b".repeat(40),
    head = "c".repeat(40);
  const ref = "refs/heads/gh-readonly-queue/main/pr-10-" + base;
  function fixture() {
    return {
      number: 10,
      state: "OPEN",
      headRefOid: head,
      baseRefName: "main",
      author: { __typename: "User" },
      mergeQueueEntry: {
        position: 1,
        baseCommit: { oid: base },
        headCommit: {
          oid: group,
          parents: { totalCount: 1, nodes: [{ oid: base }] },
        },
      },
    };
  }
  it.each([true, false])("checks the actual source commits, signed=%s", async (signed) => {
    const calls: string[] = [];
    const port = api((url, method, body) => {
      calls.push(url);
      if (url.endsWith("/graphql")) {
        expect(method).toBe("POST");
        expect(JSON.parse(body).variables).toEqual({
          owner: "GIKSN-RESEARCH",
          name: "bot-sandbox",
          number: 10,
        });
        return response({ data: { repository: { pullRequest: fixture() } } });
      }
      expect(url).toContain(base + "..." + head);
      const c = commit(head);
      if (!signed) c.commit.message = "unsigned source";
      return response({ commits: [c], total_commits: 1 });
    });
    const source = await port.queuedSourceCommits("main", base, group, ref);
    const { dcoCheck } = await import("../src/checks.js");
    expect(dcoCheck(source.commits, source.isBot).findings.length).toBe(signed ? 0 : 1);
    expect(calls).toHaveLength(2);
  });
  it.each(["absent", "head", "base", "position", "branch", "parents", "empty", "changed"])(
    "fails closed for %s mapping",
    async (problem) => {
      const pr = fixture();
      if (problem === "head") pr.mergeQueueEntry.headCommit.oid = head;
      if (problem === "base") pr.mergeQueueEntry.baseCommit.oid = head;
      if (problem === "position") pr.mergeQueueEntry.position = 2;
      if (problem === "parents") pr.mergeQueueEntry.headCommit.parents.totalCount = 2;
      if (problem === "branch") pr.baseRefName = "other";
      const port = api((url) =>
        url.endsWith("/graphql")
          ? response({ data: { repository: { pullRequest: problem === "absent" ? null : pr } } })
          : response({
              commits: problem === "empty" ? [] : [commit(group)],
              total_commits: problem === "empty" ? 0 : 1,
            }),
      );
      await expect(port.queuedSourceCommits("main", base, group, ref)).rejects.toThrow();
    },
  );
  it("rejects an untrusted ref or incorrect suffix without any API lookup", async () => {
    const port = api(() => {
      throw new Error("unexpected lookup");
    });
    await expect(
      port.queuedSourceCommits("main", base, group, "refs/heads/feature/pr-10-" + base),
    ).rejects.toThrow("ref");
    await expect(
      port.queuedSourceCommits("main", base, group, ref.replace(base, head)),
    ).rejects.toThrow("ref");
  });
});
