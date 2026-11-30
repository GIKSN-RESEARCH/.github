import { marked } from "marked";
import picomatch from "picomatch";
import type {
  ChangedFile,
  CheckResult,
  Commit,
  Config,
  Context,
  Finding,
  GitHub,
} from "./types.js";
import type { MaintainerResolver } from "./maintainers.js";

export function matches(path: string, patterns: string[]): boolean {
  return patterns.length > 0 && picomatch(patterns, { dot: true })(path);
}
export function section(body: string, heading: string): string {
  const clean = body.replace(/<!--[\s\S]*?-->/g, "");
  const tokens = marked.lexer(clean);
  let active = false;
  let output = "";
  for (const token of tokens) {
    if (token.type === "heading") {
      if (active && token.depth <= 2) break;
      if (token.depth === 2 && token.text.trim().toLowerCase() === heading.toLowerCase())
        active = true;
      continue;
    }
    if (active) output += token.raw;
  }
  return output.trim();
}
export function titleCheck(title: string): CheckResult {
  const valid =
    !/[\r\n]/.test(title) &&
    /^(feat|fix|docs|research|rfc|test|refactor|perf|chore)(\([A-Za-z0-9][^()\s]*\))?!?: \S.*$/.test(
      title,
    );
  return {
    name: "title",
    findings: valid
      ? []
      : [
          {
            code: "title",
            message:
              "Use a Conventional Commits title, for example docs: explain the contribution workflow.",
          },
        ],
  };
}
export function dcoCheck(commits: Commit[], isBotPull = false): CheckResult {
  const findings: Finding[] = [];
  if (!commits.length)
    findings.push({ code: "commits", message: "Commit list is empty; DCO cannot be verified." });
  for (const commit of commits) {
    if (commit.parentCount > 1) continue;
    const verifiedBot =
      commit.verified && commit.author?.type === "Bot" && commit.committer?.type === "Bot";
    if (isBotPull && commit.author?.type === "Bot" && commit.committer?.type === "Bot") continue;
    if (verifiedBot) continue;
    const signoffs = [
      ...commit.message.matchAll(/^Signed-off-by:[ \t]+[^<\r\n]+[ \t]+<([^<>\s]+)>[ \t]*$/gim),
    ].map((m) => m[1]?.toLowerCase());
    if (!commit.authorEmail || !signoffs.includes(commit.authorEmail.toLowerCase())) {
      findings.push({
        code: "signoff",
        message:
          "Commit " +
          commit.sha.slice(0, 12) +
          " needs a Signed-off-by trailer matching its author email. Use git commit -s for new commits. To repair existing commits, use git rebase --signoff main locally then publish a new branch and replacement PR.",
      });
    }
  }
  return { name: "dco", findings };
}
export function linkedIssues(body: string, owner: string, repo: string): number[] {
  const clean = body.replace(/<!--[\s\S]*?-->/g, "");
  const result = new Set<number>();
  const pattern =
    /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|refs)\s+(?:#(\d+)|https:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/issues\/(\d+))\b/gi;
  for (const m of clean.matchAll(pattern)) {
    if (m[1]) result.add(Number(m[1]));
    else if (
      m[2]?.toLowerCase() === owner.toLowerCase() &&
      m[3]?.toLowerCase() === repo.toLowerCase() &&
      m[4]
    )
      result.add(Number(m[4]));
  }
  return [...result].filter((n) => Number.isSafeInteger(n) && n > 0);
}
function bootstrapExempt(
  config: Config,
  context: Context,
  files: ChangedFile[],
  now: Date,
): boolean {
  const pr = context.pr;
  if (!pr) return false;
  return config.bootstrap.some(
    (rule) =>
      rule.author.toLowerCase() === pr.author.login.toLowerCase() &&
      rule.branch === pr.head.ref &&
      Date.parse(rule.expires_at) > now.getTime() &&
      files.every(
        (f) =>
          matches(f.filename, rule.paths) &&
          (!f.previousFilename || matches(f.previousFilename, rule.paths)),
      ),
  );
}
export async function policyCheck(
  github: GitHub,
  maintainers: MaintainerResolver,
  config: Config,
  context: Context,
  files: ChangedFile[],
  now = new Date(),
): Promise<CheckResult> {
  const findings: Finding[] = [];
  const pr = context.pr;
  if (!pr) return { name: "policy", findings };
  if (pr.base.ref !== context.defaultBranch)
    findings.push({ code: "base", message: "Target the repository default branch." });
  if (pr.author.type === "Bot") return { name: "policy", findings };
  if (section(pr.body, config.policy.testing_heading).length < 10)
    findings.push({
      code: "testing",
      message:
        "Fill ## " +
        config.policy.testing_heading +
        " with at least 10 characters of actual testing information.",
    });
  const touchesGpu = files.some((f) =>
    [f.filename, f.previousFilename ?? ""].some(
      (path) =>
        matches(path, config.policy.gpu_paths) && !matches(path, config.policy.gpu_exempt_paths),
    ),
  );
  if (touchesGpu && section(pr.body, config.policy.gpu_heading).length < 20)
    findings.push({
      code: "gpu",
      message: "Fill ## " + config.policy.gpu_heading + " with the hardware and GPU test output.",
    });
  const maintainer = await maintainers.isMaintainer(pr.author.login);
  const exempt =
    pr.labels.includes(config.policy.exempt_label) ||
    (maintainer &&
      (config.policy.maintainer_issue_exemption === "all" ||
        bootstrapExempt(config, context, files, now)));
  if (config.policy.require_linked_issue && !exempt) {
    const numbers = linkedIssues(pr.body, context.owner, context.repo);
    let assigned = false;
    for (const n of numbers) {
      const issue = await github.issue(n);
      if (
        issue &&
        !issue.isPullRequest &&
        issue.assignees.some((a) => a.toLowerCase() === pr.author.login.toLowerCase())
      )
        assigned = true;
    }
    if (!assigned)
      findings.push({
        code: "issue",
        message:
          "Link an issue assigned to you with Closes #number or Refs #number. Ask a maintainer to assign it until claim commands are deployed.",
      });
  }
  return { name: "policy", findings };
}
