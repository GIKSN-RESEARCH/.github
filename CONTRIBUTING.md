# Contributing to GIKSN Research

This is the contribution policy for every Open Build AI repository. Each repository adds its own `CONTRIBUTING.md` with its layout and commands.

This is the shared policy. Phase 1 adds validation workflows. Required status settings and rulesets still need the maintainer rollout in [the runbook](docs/governance/phase-1-runbook.md). Claims, review dashboards, reminders and releases remain manual until their later phases ship.

## Four kinds of contribution

| Kind | Where it goes | How it starts | Done when |
| --- | --- | --- | --- |
| Research note | `research/notes/` | An issue using the research note form | It answers its question, every claim is sourced and it is approved |
| Experiment | `research/experiments/` | An issue using the experiment form | Someone else could rerun it from what is in the folder. Negative results are merged too |
| Request for Proposal (RFP) | `rfps/` | An issue using the RFP form, then a pull request adding the RFP | The comment period has closed and the decision is written at the top |
| Code | `crates/` | An issue | All checks pass and the maintainer queues it for merge |

## The workflow

### 1. Find an issue

Issues open for contributors carry `help wanted` or `good first issue`. `good first issue` is reserved for people who have not had a pull request merged in that repository yet. Issues with `no-gpu-needed` can be done on any machine.

If what you want to do has no issue, open one using the matching form and wait for a maintainer to triage it.

### 2. Claim it

Ask a maintainer to assign the issue. Phase 2 will add `/claim` and `/unclaim`. The planned claim rules are:

- it is open, unassigned, not `blocked` and labelled `help wanted` or `good first issue`
- you have fewer than 2 open issues assigned in that repository
- for `good first issue`, you have no merged pull requests in that repository yet

Ask a maintainer to release an assignment.

A claim lasts while you are active. After 7 calendar days with no comment or linked pull request from you, a maintainer will post a reminder. After 3 more calendar days, they will release the issue. You can claim it again.

### 3. Open a pull request

- **Link the issue in the description**, for example `Closes #12`. The issue must be assigned to you.
- **Fill in every section of the template.** "How it was tested" is required.
- **Title:** Conventional Commits: `feat:`, `fix:`, `docs:`, `research:`, `rfp:`, `test:`, `refactor:`, `perf:` or `chore:`, followed by a short summary. We squash-merge, so the title becomes the commit message and the changelog line.
- **Sign off every commit** (see Sign-off below).
- **Keep it to one change.** Unrelated fixes go in their own pull request.
- **Mark it ready.** Open it as a draft while you work, then mark it ready for review. Review-time targets start when it is ready.

Exception: a maintainer can exempt a trivial fix (a typo, a broken link) from the issue rule by adding the `small-fix` label.

### 4. Review

CODEOWNERS routes review requests. While the project has one maintainer, the merge queue accepts pull requests after required checks pass and review conversations are resolved. GitHub requires zero formal approvals. Expect a first response within 3 working days of it being ready. The maintainer tracks that target manually until the Phase 3 dashboard is deployed.

Reply to review comments, push fixes as new commits (don't force-push during review) and re-request review when you're done.

If you go 14 days without responding to a review, a maintainer may close the pull request. You can reopen it when you're back.

## RFPs

1. Open an issue with the RFP form to check the idea is wanted.
2. Copy `rfps/0000-template.md` to `rfps/NNNN-short-title.md`, using the next free number, and open a pull request. Status: `Draft`.
3. When you say it is ready, a maintainer sets the status to `Final comment period` and announces it. Comments stay open for 7 days.
4. A maintainer sets `Accepted` or `Rejected`, fills in the `Decision` line with the reason and merges it either way. Rejected RFPs are kept on purpose.

Anything that changes a public API, a file format or the architecture needs an accepted RFP before code.

## Research standards

**Notes** need the sections Question, Findings, Sources and What this means for us. Sources must link to the material. Primary sources (papers, source code, official docs) beat blog posts.

**Experiments** need a folder containing:

- `README.md` with Question, Method, Result, What it means and How to rerun
- the script or notebook that produced the result
- `results.json` with the raw numbers, whose `experiment` field matches the folder name
- `env.txt` with the hardware, OS, toolchain and library versions

If it ran on Kaggle, link the exact notebook version and commit an exported copy with outputs under 1 MB. A number nobody can reproduce will not be merged.

The Phase 1 `research` check validates structure, source links, experiment companion files, environment fields, notebook output size and RFP decision records. A reviewer checks factual quality and reproducibility.

## Code standards

- Formatting and lints: `cargo fmt --all` and `cargo clippy --workspace --all-targets -- -D warnings` must be clean.
- Tests: new behaviour comes with tests, including failure paths.
- Unsafe code: allowed only in crates explicitly marked for it. Every `unsafe` block needs a `// SAFETY:` comment explaining why it is sound.
- Dependencies: a new dependency needs a reason in the pull request description. Licences, security advisories and sources are checked automatically.
- Performance: claims need benchmark output and the hardware in the pull request.
- GPU: CI has no GPU. GPU tests sit behind the `gpu` feature. If your change touches the GPU, paste the GPU test output and hardware into the pull request, or ask a maintainer to run them.

## AI tools

You can use AI tools. You are responsible for every line you submit: you must understand it, have run it and be able to answer review questions about it. Pull requests that look generated and unreviewed are closed without detailed review.

## Sign-off

We use the [Developer Certificate of Origin](https://developercertificate.org/) instead of a CLA. Every commit needs a `Signed-off-by` line whose email matches the commit author:

```bash
git commit -s -m "fix: handle empty prompts"
```

Forgot? See the DCO finding for the commit. Use `git rebase --signoff main` in a local copy, review the rewritten history then publish it on a new branch and open a replacement pull request. Do not force-push shared review history.

## Licence

Unless you explicitly state otherwise, any contribution you intentionally submit for inclusion in the work, as defined in the Apache-2.0 licence, shall be dual licensed as MIT OR Apache-2.0, without any additional terms or conditions.

## Enforcement after rollout

| Rule | Enforced by |
| --- | --- |
| Conventional Commits title | `title` check (required) |
| Every commit signed off | `dco` check (required) |
| Pull request linked to an issue assigned to you | `policy` check (required) |
| "How it was tested" filled in | `policy` check (required) |
| Formatting, lints, tests and docs | `fmt`, `clippy`, `test` and `docs` checks (required) |
| Builds on the minimum supported Rust version | `msrv` check (required) |
| Dependency licences, advisories and sources | `deny` check (required) |
| Unsafe code only where allowed, always documented | `unsafe-scope` check and the `undocumented_unsafe_blocks` lint (required) |
| Research note, experiment and RFP format | `research` check (required) |
| Formal approvals | Zero during solo maintenance. After a second maintainer joins, the review ruleset requires one independent code owner approval after the last push |
| No direct or force pushes to `main` | Branch ruleset, no exceptions |
| Claim rules and expiry | Maintainer now, command and sweep automation in Phase 2 |
| Maintainer response time | Maintainer now, dashboard in Phase 3 |
| Code of Conduct | Maintainers, using the enforcement ladder in `MAINTAINERS.md` |

## Time and exemptions

Working-day targets count Monday to Friday in Asia/Kolkata, excluding configured holidays. Claim deadlines, stale pull request deadlines, FCPs and key rotation use calendar days. A ready pull request gets a first response target of 3 working days. A response to an update has a target of 2 working days. A maintainer will remind an author 10 calendar days after requesting changes and may close after 14 days. A pull request waiting on a maintainer is never closed by that rule.

The `small-fix` label exempts only the linked-issue rule. Maintainers in Rust repositories are exempt from that rule. The central automation repository has only a named author, branch, path and expiry scoped bootstrap exception. Sign-off, testing and GPU evidence checks still apply. Maintainers apply labels to issues and pull requests. Automation can manage label definitions only.

## Talking

Use GitHub Discussions for questions and design conversation. Decisions are made and recorded on GitHub: in issues, RFPs and pull requests.
