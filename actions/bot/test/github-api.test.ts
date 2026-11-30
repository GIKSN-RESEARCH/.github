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
