import { readFileSync } from "node:fs";
import type {
  ChangedFile,
  Comment,
  Commit,
  Config,
  Context,
  GitHub,
  Issue,
  LabelDefinition,
  PullRequest,
  Repository,
} from "../src/types.js";
import { checkedConfig, yamlObject } from "../src/config.js";
import pull from "./fixtures/pull-request.json" with { type: "json" };

export function config(): Config {
  return checkedConfig(yamlObject(readFileSync("config/defaults.yml", "utf8"), "fixture config"));
}
export function context(): Context {
  return {
    owner: "GIKSN-RESEARCH",
    repo: "bot-sandbox",
    event: "pull_request",
    defaultBranch: "main",
    baseSha: pull.base.sha,
    headSha: pull.head.sha,
    pr: structuredClone(pull) as PullRequest,
  };
}
export function signedCommit(): Commit {
  return {
    sha: "c".repeat(40),
    message: "docs: fixture\n\nSigned-off-by: Alice <alice@example.test>",
    authorEmail: "alice@example.test",
    author: { login: "alice", type: "User" },
    committer: { login: "alice", type: "User" },
    parentCount: 1,
    verified: false,
  };
}
export class FakeGitHub implements GitHub {
  readonly writes: { operation: string; args: unknown[] }[] = [];
  readonly reads: string[] = [];
  readonly files = new Map<string, string>();
  readonly issues = new Map<number, Issue>();
  readonly commentList: Comment[] = [];
  readonly labelList: LabelDefinition[] = [];
  readonly permissions = new Map<string, string>();
  readonly members = new Set<string>();
  readonly commits = [signedCommit()];
  repoName = "bot-sandbox";
  changed: ChangedFile[] = [{ filename: "README.md", status: "modified" }];
  pr = context().pr!;
  treePaths: string[] | null = null;
  async repository(): Promise<Repository> {
    return { owner: "GIKSN-RESEARCH", name: this.repoName, defaultBranch: "main" };
  }
  async pullRequest(): Promise<PullRequest> {
    return structuredClone(this.pr);
  }
  async pullCommits(): Promise<Commit[]> {
    return structuredClone(this.commits);
  }
  async compareCommits(): Promise<Commit[]> {
    return structuredClone(this.commits);
  }
  async changedFiles(): Promise<ChangedFile[]> {
    return structuredClone(this.changed);
  }
  async file(path: string, ref: string): Promise<string | null> {
    this.reads.push(ref + ":" + path);
    return this.files.get(ref + ":" + path) ?? this.files.get(path) ?? null;
  }
  async tree(): Promise<string[]> {
    return this.treePaths ?? [...this.files.keys()].filter((p) => !p.includes(":"));
  }
  async issue(number: number): Promise<Issue | null> {
    return structuredClone(this.issues.get(number) ?? null);
  }
  async comments(): Promise<Comment[]> {
    return structuredClone(this.commentList);
  }
  async openIssues(): Promise<Issue[]> {
    return structuredClone([...this.issues.values()].filter((i) => i.state === "open"));
  }
  async permission(login: string): Promise<string> {
    this.reads.push("permission:" + login);
    return this.permissions.get(login) ?? "read";
  }
  async teamMember(team: string, login: string): Promise<boolean> {
    this.reads.push("team:" + team + ":" + login);
    return this.members.has(login);
  }
  async labels(): Promise<LabelDefinition[]> {
    return structuredClone(this.labelList);
  }
  async createLabel(label: LabelDefinition): Promise<void> {
    this.writes.push({ operation: "createLabel", args: [label] });
    this.labelList.push(structuredClone(label));
  }
  async updateLabel(name: string, label: LabelDefinition): Promise<void> {
    this.writes.push({ operation: "updateLabel", args: [name, label] });
    const index = this.labelList.findIndex((l) => l.name === name);
    if (index < 0) throw new Error("Missing label");
    this.labelList[index] = structuredClone(label);
  }
  async createIssue(title: string, body: string): Promise<number> {
    this.writes.push({ operation: "createIssue", args: [title, body] });
    const number = this.issues.size + 1000;
    this.issues.set(number, {
      number,
      body,
      title,
      author: { login: "github-actions[bot]", type: "Bot" },
      assignees: [],
      isPullRequest: false,
      state: "open",
    });
    return number;
  }
  async updateIssue(number: number, body: string, close = false): Promise<void> {
    this.writes.push({ operation: "updateIssue", args: [number, body, close] });
    const issue = this.issues.get(number);
    if (!issue) throw new Error("Missing issue");
    issue.body = body;
    if (close) issue.state = "closed";
  }
  async createComment(number: number, body: string): Promise<void> {
    this.writes.push({ operation: "createComment", args: [number, body] });
    this.commentList.push({
      id: this.commentList.length + 1,
      body,
      author: { login: "github-actions[bot]", type: "Bot" },
      createdAt: "2026-11-30T12:00:00Z",
    });
  }
  async updateComment(id: number, body: string): Promise<void> {
    this.writes.push({ operation: "updateComment", args: [id, body] });
    const comment = this.commentList.find((c) => c.id === id);
    if (!comment) throw new Error("Missing comment");
    comment.body = body;
  }
}
