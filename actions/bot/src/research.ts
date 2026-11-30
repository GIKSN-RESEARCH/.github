import { createHash } from "node:crypto";
import { marked } from "marked";
import type { ChangedFile, CheckResult, Config, Context, Finding, GitHub } from "./types.js";
import type { MaintainerResolver } from "./maintainers.js";
import { section } from "./checks.js";

export function designDigest(source: string): string {
  const text = source.replace(/\r\n/g, "\n");
  const boundary = text.search(/^##[ \t]/m);
  const header = boundary < 0 ? text : text.slice(0, boundary);
  const body = boundary < 0 ? "" : text.slice(boundary);
  const normalized = header.replace(/^[ \t]*-[ \t]*(?:Status|Decision):.*$/gim, "") + body;
  return createHash("sha256").update(normalized).digest("hex");
}
function hasHeading(source: string, heading: string): boolean {
  return marked
    .lexer(source.replace(/<!--[\s\S]*?-->/g, ""))
    .some(
      (t) =>
        t.type === "heading" && t.depth === 2 && t.text.toLowerCase() === heading.toLowerCase(),
    );
}
function isTemplate(path: string, config: Config): boolean {
  return config.validation.template_prefixes.some((p) =>
    p.endsWith("/") ? path.startsWith(p) : path === p,
  );
}
function needHeadings(
  source: string,
  headings: string[],
  path: string,
  findings: Finding[],
  requireContent: boolean,
) {
  for (const heading of headings) {
    if (!hasHeading(source, heading) || (requireContent && !section(source, heading)))
      findings.push({
        code: "research-section",
        message: path + " needs a populated " + heading + " section.",
      });
  }
}
function field(source: string, name: string): string {
  const header = source.split(/^##[ \t]/m)[0]?.replace(/<!--[\s\S]*?-->/g, "") ?? "";
  const values = [
    ...header.matchAll(new RegExp("^[ \\t]*-[ \\t]*" + name + ":[ \\t]*(.*)$", "gmi")),
  ];
  return values.length === 1 ? (values[0]?.[1]?.trim() ?? "") : "";
}
interface Decision {
  status: string;
  reason: string;
  design_sha256: string;
  fcp_ends_at: string;
  fcp_comment_id: number;
  actor?: string;
  command_comment_id?: number;
}
function decision(body: string): Decision | null {
  const value = /<!-- giksn:rfp-decision (\{[^\r\n]*\}) -->/.exec(body)?.[1];
  if (!value) return null;
  try {
    const d: unknown = JSON.parse(value);
    if (!d || typeof d !== "object") return null;
    const r = d as Record<string, unknown>;
    if (
      !["Accepted", "Rejected"].includes(String(r.status)) ||
      typeof r.reason !== "string" ||
      !r.reason.trim() ||
      typeof r.design_sha256 !== "string" ||
      typeof r.fcp_ends_at !== "string" ||
      !Number.isSafeInteger(r.fcp_comment_id)
    )
      return null;
    return r as unknown as Decision;
  } catch {
    return null;
  }
}

export async function researchCheck(
  github: GitHub,
  maintainers: MaintainerResolver,
  config: Config,
  context: Context,
  files: ChangedFile[],
  now = new Date(),
  botLogin = "github-actions[bot]",
): Promise<CheckResult> {
  const findings: Finding[] = [];
  const changed = files.filter((f) => f.status !== "removed" && !isTemplate(f.filename, config));
  const paths = new Set((await github.tree(context.headSha)).filter((p) => !isTemplate(p, config)));
  for (const file of changed) {
    const path = file.filename;
    if (path.startsWith("rfcs/")) {
      findings.push({
        code: "proposal-location",
        message: path + ": move this proposal to rfps/ and use the RFP template.",
      });
      continue;
    }
    if (
      (/^research\/notes\/[^/]+\.md$/.test(path) || /^rfps\/[^/]+\.md$/.test(path)) &&
      !path.endsWith("/README.md") &&
      !/\/\d{4}-[^/]+\.md$/.test(path)
    ) {
      findings.push({
        code: "numbering",
        message: path + " needs a four-digit number and short title.",
      });
      continue;
    }
    if (
      path.startsWith("research/experiments/") &&
      path.split("/").length > 3 &&
      !/^research\/experiments\/\d{4}-[^/]+\//.test(path)
    ) {
      findings.push({
        code: "numbering",
        message: path + " needs a four-digit experiment folder number.",
      });
      continue;
    }
    if (/^research\/notes\/\d{4}-[^/]+\.md$/.test(path)) {
      const source = await github.file(path, context.headSha, config.validation.max_file_bytes);
      if (source === null) throw new Error("Research note could not be read");
      needHeadings(
        source,
        ["Question", "Findings", "Sources", "What this means for us"],
        path,
        findings,
        true,
      );
      if (!/https?:\/\/|\[[^\]]+\]\([^)]+\)/.test(section(source, "Sources")))
        findings.push({ code: "sources", message: path + " needs source links." });
    } else if (/^rfps\/\d{4}-[^/]+\.md$/.test(path)) {
      const source = await github.file(path, context.headSha, config.validation.max_file_bytes);
      if (source === null) throw new Error("RFP could not be read");
      needHeadings(
        source,
        [
          "Summary",
          "Motivation",
          "Design",
          "Alternatives",
          "How it will be verified",
          "Open questions",
        ],
        path,
        findings,
        false,
      );
      const status = field(source, "Status");
      if (!["Draft", "Final comment period", "Accepted", "Rejected"].includes(status))
        findings.push({ code: "rfp-status", message: path + " needs one valid RFP status." });
      if (["Accepted", "Rejected"].includes(status)) {
        const reason = field(source, "Decision");
        if (!reason || /\(filled in|placeholder/i.test(reason))
          findings.push({ code: "rfp-decision", message: path + " needs a recorded Decision." });
        const related = context.pr ? [context.pr.number] : [];
        if (!context.pr) {
          const discussion = field(source, "Discussion");
          const m = new RegExp(
            "https://github\\.com/" + context.owner + "/" + context.repo + "/pull/(\\d+)",
            "i",
          ).exec(discussion);
          if (m?.[1]) related.push(Number(m[1]));
        }
        let matched = false;
        for (const n of related) {
          const comments = await github.comments(n);
          for (const comment of comments.sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
            const d = decision(comment.body);
            if (!d) continue;
            let trusted = false;
            if (comment.author.type === "User")
              trusted = await maintainers.isMaintainer(comment.author.login);
            if (
              comment.author.type === "Bot" &&
              comment.author.login.toLowerCase() === botLogin.toLowerCase() &&
              typeof d.actor === "string" &&
              Number.isSafeInteger(d.command_comment_id)
            ) {
              const command = comments.find(
                (c) =>
                  c.id === d.command_comment_id &&
                  c.author.type === "User" &&
                  c.author.login.toLowerCase() === d.actor?.toLowerCase() &&
                  c.createdAt <= comment.createdAt,
              );
              const verb = d.status === "Accepted" ? "/accept " : "/reject ";
              trusted = Boolean(
                command &&
                command.body.split("\n")[0]?.trim() === verb + d.reason &&
                (await maintainers.isMaintainer(command.author.login)),
              );
            }
            if (!trusted) continue;
            const fcp = comments.find(
              (c) =>
                c.id === d.fcp_comment_id && c.author.type === "User" && c.body.trim() === "/fcp",
            );
            const end = Date.parse(d.fcp_ends_at);
            const earliest = fcp
              ? Date.parse(fcp.updatedAt ?? fcp.createdAt) + config.sla.rfp_fcp_days * 86_400_000
              : Infinity;
            const elapsed =
              fcp &&
              (await maintainers.isMaintainer(fcp.author.login)) &&
              end >= earliest &&
              Date.parse(comment.updatedAt ?? comment.createdAt) >= end &&
              end <= now.getTime();
            if (
              d.status === status &&
              d.reason.trim() === reason &&
              d.design_sha256 === designDigest(source) &&
              Number.isFinite(end) &&
              elapsed
            )
              matched = true;
            break;
          }
        }
        if (!matched)
          findings.push({
            code: "rfp-record",
            message:
              path +
              " needs a matching trusted decision record for this design after the final comment period.",
          });
      }
    }
  }
  const experiments = new Set(
    changed
      .map((f) => /^research\/experiments\/(\d{4}-[^/]+)\//.exec(f.filename)?.[1])
      .filter((v): v is string => Boolean(v)),
  );
  for (const experiment of experiments) {
    const base = "research/experiments/" + experiment + "/";
    const readme = await github.file(
      base + "README.md",
      context.headSha,
      config.validation.max_file_bytes,
    );
    const raw = await github.file(
      base + "results.json",
      context.headSha,
      config.validation.max_file_bytes,
    );
    const env = await github.file(
      base + "env.txt",
      context.headSha,
      config.validation.max_file_bytes,
    );
    if (readme === null || raw === null || env === null) {
      findings.push({
        code: "experiment-files",
        message: base + " needs README.md, results.json and env.txt.",
      });
      continue;
    }
    needHeadings(
      readme,
      ["Question", "Method", "Result", "What it means", "How to rerun"],
      base + "README.md",
      findings,
      true,
    );
    try {
      const result: unknown = JSON.parse(raw);
      if (!result || typeof result !== "object" || Array.isArray(result))
        throw new Error("Expected an object");
      const r = result as Record<string, unknown>;
      if (
        r.experiment !== experiment ||
        !r.metrics ||
        typeof r.metrics !== "object" ||
        Array.isArray(r.metrics) ||
        !Array.isArray(r.runs)
      )
        throw new Error("Wrong result format");
    } catch {
      findings.push({
        code: "results",
        message:
          base +
          "results.json needs a matching experiment name, a metrics object and a runs array.",
      });
    }
    if (
      !/^os:[ \t]*\S.*$/im.test(env) ||
      !/^(?:rustc|toolchain):[ \t]*\S.*$/im.test(env) ||
      !/^(?:hardware|gpu|cpu):[ \t]*\S.*$/im.test(env)
    )
      findings.push({
        code: "environment",
        message: base + "env.txt needs populated OS, toolchain and hardware fields.",
      });
    const scripts = [...paths].filter(
      (p) => p.startsWith(base) && /\.(?:py|ipynb|rs|sh|js|ts|go|R|jl)$/.test(p),
    );
    if (!scripts.length)
      findings.push({ code: "experiment-script", message: base + "needs its script or notebook." });
    for (const path of scripts.filter((p) => p.endsWith(".ipynb"))) {
      const text = await github.file(path, context.headSha, config.validation.max_file_bytes);
      try {
        const notebook = JSON.parse(text ?? "") as { cells?: { outputs?: unknown[] }[] };
        if (!Array.isArray(notebook.cells)) throw new Error("No cells");
        const size = Buffer.byteLength(
          JSON.stringify(notebook.cells.flatMap((c) => c.outputs ?? [])),
        );
        if (size > 1024 * 1024)
          findings.push({
            code: "notebook-output",
            message:
              path +
              " has more than 1 MB of outputs; clear them and retain raw results separately.",
          });
      } catch {
        findings.push({ code: "notebook", message: path + " is not a readable notebook." });
      }
    }
  }
  return { name: "research", findings };
}
