export interface Config {
  version: 1;
  enabled: boolean;
  dry_run: boolean;
  profile: "rust" | "automation";
  timezone: string;
  identity: { mode: "auto" | "actions-token" };
  maintainers: {
    source: "config" | "team";
    logins: string[];
    include_repo_admins: boolean;
    team: string;
  };
  claims: {
    claimable_labels: string[];
    first_timer_label: string;
    blocked_label: string;
    max_open_per_user: number;
    warn_after_days: number;
    release_after_days: number;
  };
  sla: {
    triage_working_days: number;
    first_response_working_days: number;
    rereview_working_days: number;
    rfc_fcp_days: number;
  };
  stale_prs: { warn_after_days: number; close_after_days: number };
  policy: {
    require_linked_issue: boolean;
    exempt_label: string;
    testing_heading: string;
    gpu_heading: string;
    gpu_paths: string[];
    gpu_exempt_paths: string[];
    max_mutations_per_run: number;
    maintainer_issue_exemption: "all" | "bootstrap";
  };
  unsafe: { allowed_crates: string[] };
  areas: Record<string, string[]>;
  welcome: { enabled: boolean };
  digest: { enabled: boolean; discussion_category: string; day: string };
  time: {
    holidays: string[];
    claims: "calendar";
    stale_prs: "calendar";
    fcp: "calendar";
    key_rotation: "calendar";
  };
  validation: { max_file_bytes: number; template_prefixes: string[] };
  bootstrap: {
    author: string;
    branch: string;
    expires_at: string;
    paths: string[];
    reason: string;
  }[];
}

export interface RepositorySpec {
  name: string;
  profile: "rust" | "automation";
  required_checks: string[];
  discussions: boolean;
}

export interface LabelDefinition {
  name: string;
  color: string;
  description: string;
}

export interface Actor {
  login: string;
  type: string;
}
export interface PullRequest {
  number: number;
  author: Actor;
  body: string;
  title: string;
  base: { ref: string; sha: string };
  head: { ref: string; sha: string };
  labels: string[];
  draft: boolean;
}
export interface Commit {
  sha: string;
  message: string;
  authorEmail: string;
  author: Actor | null;
  committer: Actor | null;
  parentCount: number;
  verified: boolean;
}
export interface ChangedFile {
  filename: string;
  status: string;
  previousFilename?: string;
}
export interface Comment {
  id: number;
  body: string;
  author: Actor;
  createdAt: string;
  updatedAt?: string;
}
export interface Issue {
  number: number;
  body: string;
  title: string;
  author: Actor;
  assignees: string[];
  isPullRequest: boolean;
  state: string;
}
export interface Repository {
  owner: string;
  name: string;
  defaultBranch: string;
}
export interface Context {
  owner: string;
  repo: string;
  event: string;
  defaultBranch: string;
  baseSha: string;
  headSha: string;
  pr: PullRequest | null;
}
export interface Finding {
  code: string;
  message: string;
}
export interface CheckResult {
  name: string;
  findings: Finding[];
}
export interface Identity {
  mode: "actions-token" | "app";
  botLogin: string;
  token: string;
  notices: string[];
}

export interface GitHub {
  repository(): Promise<Repository>;
  pullRequest(number: number): Promise<PullRequest>;
  pullCommits(number: number): Promise<Commit[]>;
  compareCommits(base: string, head: string): Promise<Commit[]>;
  changedFiles(context: Context): Promise<ChangedFile[]>;
  file(path: string, ref: string, maxBytes?: number): Promise<string | null>;
  tree(ref: string): Promise<string[]>;
  issue(number: number): Promise<Issue | null>;
  comments(number: number): Promise<Comment[]>;
  openIssues(): Promise<Issue[]>;
  permission(login: string): Promise<string>;
  teamMember(team: string, login: string): Promise<boolean>;
  labels(): Promise<LabelDefinition[]>;
  createLabel(label: LabelDefinition): Promise<void>;
  updateLabel(currentName: string, label: LabelDefinition): Promise<void>;
  createIssue(title: string, body: string): Promise<number>;
  updateIssue(number: number, body: string, close?: boolean): Promise<void>;
  createComment(number: number, body: string): Promise<void>;
  updateComment(id: number, body: string): Promise<void>;
}
