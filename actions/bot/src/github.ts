import { Octokit } from "@octokit/rest";
import { retry } from "@octokit/plugin-retry";
import { throttling } from "@octokit/plugin-throttling";
import type {
  Actor,
  ChangedFile,
  Comment,
  Commit,
  Context,
  GitHub,
  Issue,
  LabelDefinition,
  PullRequest,
  Repository,
} from "./types.js";

const Client = Octokit.plugin(retry, throttling);
export function client(token: string): Octokit {
  return new Client({
    auth: token,
    retry: { doNotRetry: [400, 401, 403, 404, 422] },
    throttle: {
      onRateLimit: (_retryAfter, _options, _octokit, retryCount) => retryCount < 2,
      onSecondaryRateLimit: (_retryAfter, _options, _octokit, retryCount) => retryCount < 2,
    },
  });
}

function missing(error: unknown): boolean {
  return typeof error === "object" && error !== null && "status" in error && error.status === 404;
}
function actor(user: unknown): Actor | null {
  if (
    !user ||
    typeof user !== "object" ||
    !("login" in user) ||
    !("type" in user) ||
    typeof user.login !== "string" ||
    typeof user.type !== "string"
  )
    return null;
  return { login: user.login, type: user.type };
}
function requiredActor(user: unknown): Actor {
  const result = actor(user);
  if (!result) throw new Error("GitHub omitted the actor identity");
  return result;
}
type ApiCommit = {
  sha: string;
  commit: {
    message: string;
    author: { email?: string | null } | null;
    verification?: { verified: boolean };
  };
  author: unknown;
  committer: unknown;
  parents: { sha: string }[];
};
function commit(value: ApiCommit): Commit {
  return {
    sha: value.sha,
    message: value.commit.message,
    authorEmail: value.commit.author?.email ?? "",
    author: actor(value.author),
    committer: actor(value.committer),
    parentCount: value.parents.length,
    verified: value.commit.verification?.verified ?? false,
  };
}

export class GitHubApi implements GitHub {
  constructor(
    readonly api: Octokit,
    readonly owner: string,
    readonly repo: string,
  ) {}
  private get scope() {
    return { owner: this.owner, repo: this.repo };
  }
  async repository(): Promise<Repository> {
    const { data } = await this.api.repos.get(this.scope);
    return { owner: data.owner.login, name: data.name, defaultBranch: data.default_branch };
  }
  async pullRequest(number: number): Promise<PullRequest> {
    const { data } = await this.api.pulls.get({ ...this.scope, pull_number: number });
    return {
      number: data.number,
      author: requiredActor(data.user),
      body: data.body ?? "",
      title: data.title,
      base: { ref: data.base.ref, sha: data.base.sha },
      head: { ref: data.head.ref, sha: data.head.sha },
      labels: data.labels.map((l) => l.name),
      draft: data.draft ?? false,
    };
  }
  async pullCommits(number: number): Promise<Commit[]> {
    const { data: pr } = await this.api.pulls.get({ ...this.scope, pull_number: number });
    if (pr.commits > 250) return this.compareCommits(pr.base.sha, pr.head.sha);
    const values = await this.api.paginate(this.api.pulls.listCommits, {
      ...this.scope,
      pull_number: number,
      per_page: 100,
    });
    if (values.length !== pr.commits) throw new Error("Incomplete PR commit list");
    return values.map(commit);
  }
  async compareCommits(base: string, head: string): Promise<Commit[]> {
    const result: Commit[] = [];
    for (let page = 1; page <= 100; page++) {
      const { data } = await this.api.repos.compareCommitsWithBasehead({
        ...this.scope,
        basehead: base + "..." + head,
        per_page: 100,
        page,
      });
      result.push(...data.commits.map(commit));
      if (result.length >= data.total_commits) return result;
      if (data.commits.length === 0) throw new Error("Incomplete comparison commit list");
    }
    throw new Error("Commit comparison exceeds the validation limit");
  }
  async queuedSourceCommits(
    baseBranch: string,
    baseSha: string,
    groupSha: string,
    headRef: unknown,
  ) {
    const prefix = "gh-readonly-queue/" + baseBranch + "/pr-";
    const ref = typeof headRef === "string" ? headRef.replace(/^refs\/heads\//, "") : "";
    const match = ref.startsWith(prefix)
      ? /^(\d+)-([0-9a-f]{40})$/.exec(ref.slice(prefix.length))
      : null;
    if (!match || match[2] !== baseSha || !Number.isSafeInteger(Number(match[1]))) {
      throw new Error("Unrecognized single-PR merge group ref or base SHA");
    }
    const number = Number(match[1]);
    // GitHub's single-parent squash has the queue identity. Resolve its source on the
    // active queue entry and validate the original immutable commits instead.
    const { repository } = await this.api.graphql<{
      repository: {
        pullRequest: {
          state: string;
          number: number;
          headRefOid: string;
          baseRefName: string;
          author: { __typename: string } | null;
          mergeQueueEntry: {
            position: number;
            baseCommit: { oid: string } | null;
            headCommit: {
              oid: string;
              parents: { totalCount: number; nodes: { oid: string }[] };
            } | null;
          } | null;
        } | null;
      } | null;
    }>(
      `query QueuedSource($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) {
        pullRequest(number: $number) {
          number state headRefOid baseRefName author { __typename }
          mergeQueueEntry {
            position baseCommit { oid }
            headCommit { oid parents(first: 1) { totalCount nodes { oid } } }
          }
        }
      }
    }`,
      { owner: this.owner, name: this.repo, number },
    );
    const pull = repository?.pullRequest;
    const entry = pull?.mergeQueueEntry;
    if (
      !pull ||
      pull.state !== "OPEN" ||
      pull.number !== number ||
      pull.baseRefName !== baseBranch ||
      !/^[a-f0-9]{40}$/.test(pull.headRefOid) ||
      entry?.position !== 1 ||
      entry.baseCommit?.oid !== baseSha ||
      entry.headCommit?.oid !== groupSha ||
      entry.headCommit.parents.totalCount !== 1 ||
      entry.headCommit.parents.nodes[0]?.oid !== baseSha
    ) {
      throw new Error("Merge group does not match an active single-PR squash queue entry");
    }
    const commits = await this.compareCommits(baseSha, pull.headRefOid);
    if (!commits.length || commits.at(-1)?.sha !== pull.headRefOid) {
      throw new Error("Source commit comparison did not reach the queued PR head");
    }
    return {
      commits,
      isBot: pull.author?.__typename === "Bot",
      number: pull.number,
      head: pull.headRefOid,
    };
  }
  async changedFiles(context: Context): Promise<ChangedFile[]> {
    if (context.pr) {
      const files = await this.api.paginate(this.api.pulls.listFiles, {
        ...this.scope,
        pull_number: context.pr.number,
        per_page: 100,
      });
      if (files.length >= 3000)
        throw new Error("PR exceeds the API file-list limit; split it before validation");
      return files.map((f) => ({
        filename: f.filename,
        status: f.status,
        ...(f.previous_filename ? { previousFilename: f.previous_filename } : {}),
      }));
    }
    const result = await this.api.repos.compareCommitsWithBasehead({
      ...this.scope,
      basehead: context.baseSha + "..." + context.headSha,
      per_page: 100,
    });
    if (!result.data.files || result.data.files.length >= 300)
      throw new Error("Merge group file list is unavailable or reaches the API limit");
    return result.data.files.map((f) => ({
      filename: f.filename,
      status: f.status,
      ...(f.previous_filename ? { previousFilename: f.previous_filename } : {}),
    }));
  }
  async file(path: string, ref: string, maxBytes = 20 * 1024 * 1024): Promise<string | null> {
    try {
      const response = await this.api.repos.getContent({ ...this.scope, path, ref });
      const item = response.data;
      if (Array.isArray(item) || item.type !== "file") throw new Error(path + " is not a file");
      if (item.size > maxBytes)
        throw new Error(path + " exceeds the configured validation size limit");
      if (item.content && item.encoding === "base64")
        return Buffer.from(item.content, "base64").toString("utf8");
      const blob = await this.api.git.getBlob({ ...this.scope, file_sha: item.sha });
      if (blob.data.encoding !== "base64" || (blob.data.size ?? Infinity) > maxBytes)
        throw new Error("Unsupported or oversized Git blob");
      return Buffer.from(blob.data.content, "base64").toString("utf8");
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  }
  async tree(ref: string): Promise<string[]> {
    const response = await this.api.git.getTree({ ...this.scope, tree_sha: ref, recursive: "1" });
    if (response.data.truncated)
      throw new Error("Tree is truncated; validation cannot safely continue");
    return response.data.tree
      .filter((f) => f.type === "blob")
      .map((f) => f.path ?? "")
      .filter(Boolean);
  }
  async issue(number: number): Promise<Issue | null> {
    try {
      const { data } = await this.api.issues.get({ ...this.scope, issue_number: number });
      return {
        number: data.number,
        body: data.body ?? "",
        title: data.title,
        author: requiredActor(data.user),
        assignees: (data.assignees ?? []).map((u) => u.login),
        isPullRequest: Boolean(data.pull_request),
        state: data.state,
      };
    } catch (error) {
      if (missing(error)) return null;
      throw error;
    }
  }
  async comments(number: number): Promise<Comment[]> {
    const values = await this.api.paginate(this.api.issues.listComments, {
      ...this.scope,
      issue_number: number,
      per_page: 100,
    });
    return values.map((c) => ({
      id: c.id,
      body: c.body ?? "",
      author: requiredActor(c.user),
      createdAt: c.created_at,
      updatedAt: c.updated_at,
    }));
  }
  async openIssues(): Promise<Issue[]> {
    const values = await this.api.paginate(this.api.issues.listForRepo, {
      ...this.scope,
      state: "open",
      per_page: 100,
    });
    return values
      .filter((i) => !i.pull_request)
      .map((i) => ({
        number: i.number,
        body: i.body ?? "",
        title: i.title,
        author: requiredActor(i.user),
        assignees: (i.assignees ?? []).map((u) => u.login),
        isPullRequest: false,
        state: i.state,
      }));
  }
  async permission(login: string): Promise<string> {
    const { data } = await this.api.repos.getCollaboratorPermissionLevel({
      ...this.scope,
      username: login,
    });
    if (data.user?.permissions?.admin) return "admin";
    if (data.user?.permissions?.maintain || data.role_name === "maintain") return "maintain";
    return data.permission;
  }
  async teamMember(team: string, login: string): Promise<boolean> {
    try {
      const { data } = await this.api.teams.getMembershipForUserInOrg({
        org: this.owner,
        team_slug: team,
        username: login,
      });
      return data.state === "active";
    } catch (error) {
      if (missing(error)) return false;
      throw error;
    }
  }
  async labels(): Promise<LabelDefinition[]> {
    return (
      await this.api.paginate(this.api.issues.listLabelsForRepo, { ...this.scope, per_page: 100 })
    ).map((l) => ({
      name: l.name,
      color: l.color.toLowerCase(),
      description: l.description ?? "",
    }));
  }
  async createLabel(label: LabelDefinition): Promise<void> {
    await this.api.issues.createLabel({ ...this.scope, ...label });
  }
  async updateLabel(currentName: string, label: LabelDefinition): Promise<void> {
    await this.api.issues.updateLabel({
      ...this.scope,
      name: currentName,
      new_name: label.name,
      color: label.color,
      description: label.description,
    });
  }
  async createIssue(title: string, body: string): Promise<number> {
    return (await this.api.issues.create({ ...this.scope, title, body })).data.number;
  }
  async updateIssue(number: number, body: string, close = false): Promise<void> {
    await this.api.issues.update({
      ...this.scope,
      issue_number: number,
      body,
      ...(close ? { state: "closed" as const } : {}),
    });
  }
  async createComment(number: number, body: string): Promise<void> {
    await this.api.issues.createComment({ ...this.scope, issue_number: number, body });
  }
  async updateComment(id: number, body: string): Promise<void> {
    await this.api.issues.updateComment({ ...this.scope, comment_id: id, body });
  }
}
