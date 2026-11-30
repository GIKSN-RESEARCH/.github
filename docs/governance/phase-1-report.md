# Phase 1 foundation and rollout evidence

The shared foundation runs in `.github`. Repository callers pin a reviewed central commit. This report records the sandbox acceptance and the production rollout separately.

## What ships

- The central action checks DCO, the PR title, assigned issues, testing and GPU evidence, RFP decisions and unsafe Rust changes. For Rust repositories, CI also checks formatting, Clippy, CPU tests, documentation, Rust 1.85.0 and dependency policy. The research crates are scaffolds.
- Trusted-base metadata can update one guidance comment per PR. Label sync restores canonical definitions, preserves extra definitions and tracks drift in one issue per repository. Both use repository-scoped workflow credentials during this phase.
- The integrity rules require a PR, resolved review threads, eleven checks from GitHub Actions and a squash merge queue. The solo-maintainer review policy requires zero approvals, including on contributor PRs. CODEOWNERS continues to request review. When a second maintainer joins, restore independent review on all four repositories and verify it with a queued PR. [Solo policy and restoration templates](https://github.com/GIKSN-RESEARCH/.github/pull/7)
- The proposal workflow uses RFP (Request for Proposal), numbered files in `rfps/` and the labels `rfp` and `needs-rfp`. The original research proposals moved with their history. The terminology migration preserved the IDs of existing labels and their assignments. [Central policy](https://github.com/GIKSN-RESEARCH/.github/pull/6), [inference migration](https://github.com/GIKSN-RESEARCH/inference/pull/12), [ThinkGraph migration](https://github.com/GIKSN-RESEARCH/ThinkGraph/pull/16)

## Sandbox acceptance

| Scenario | Evidence |
| --- | --- |
| S4 — missing assigned issue | With the sandbox maintainer subject to the contributor rule, metadata rejected the missing link. Linking the assigned issue on the same commit passed and resolved the same guidance comment. [Failure](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432901176), [recovery](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46433191751), [comment](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/14#issuecomment-7280532100) |
| S5 — unsigned source commit | DCO rejected the unsigned commit, the bot provided the repair, and a signed replacement passed. [Failure](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46431037959/job/141890566994), [guidance](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/8#issuecomment-7280399303), [recovery](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432379831/job/141895247511) |
| S6 — missing GPU evidence | The bot identified the kernel change and missing GPU results. Removing the synthetic kernel change cleared the finding. [Guidance](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/4#issuecomment-7280375088), [recovery](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432275676/job/141895023739) |
| S7 — direct push | GitHub rejected a signed direct push by the org admin. The rejection was repeated after switching the review policy to solo mode. [Rule insight](https://github.com/GIKSN-RESEARCH/bot-sandbox/rules/insights/5457493086) |
| S13 — missing RFP decision | The deployed workflow rejected an Accepted RFP without a Decision and passed the repaired Draft on the same PR. [Failure](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46438089102/job/141915398084), [recovery](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46438243757/job/141915946262) |
| S14 — label drift | Sync restored a deleted, unused canonical definition. A repeat run cleared the entry in the same drift issue. The human-applied label on the test issue survived both runs. [Restoration](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430819778), [replay](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430876010), [drift issue](https://github.com/GIKSN-RESEARCH/bot-sandbox/issues/5) |
| S21 — workflow-token mode | Read-only checks, metadata and label writes ran with the GitHub Actions repository token. [Validation](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432278539), [metadata](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432275676), [label writer](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430819778) |

The first queue attempt exposed a DCO failure on GitHub’s temporary squash commit. The repaired check resolves the source PR from the queue and validates the original contributor commits. All eleven required checks passed on the queued revision, and GitHub merged that exact revision. The RFP label sync also passed and preserved label IDs. [DCO repair](https://github.com/GIKSN-RESEARCH/.github/pull/8), [queued PR](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/16), [queue validation](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46437507957), [label sync](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46438098403)

The sandbox also exercised the writer kill switch and caught a missing permission for guidance comments. The repair grants PR write access to trusted metadata while keeping contribution validation read-only. [Kill switch](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46431496786), [permission fix](https://github.com/GIKSN-RESEARCH/.github/pull/5)

## Production rollout

The central foundation merged in [PR #2](https://github.com/GIKSN-RESEARCH/.github/pull/2). Its initial read-only rollout verified the assigned-issue check against an actual central PR. [Failure](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46430208192), [recovery](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46430349432)

The central writer rollout and the two Rust caller PRs deployed the shared workflows, each with a repository-scoped token. [Central deployment](https://github.com/GIKSN-RESEARCH/.github/pull/4), [inference deployment](https://github.com/GIKSN-RESEARCH/inference/pull/11), [ThinkGraph deployment](https://github.com/GIKSN-RESEARCH/ThinkGraph/pull/15)

The central policy rejected a signed PR that omitted its assigned issue. Restoring the issue link on the same source commit passed. The bot updated the same comment in place. [Failure](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46438723160/job/141917797147), [recovery](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46438818858/job/141918123713), [guidance](https://github.com/GIKSN-RESEARCH/.github/pull/11#issuecomment-7281347196).

| Repository | Production acceptance |
| --- | --- |
| `.github` | DCO and RFP checks exercised on disposable drafts. [Failure](https://github.com/GIKSN-RESEARCH/.github/pull/12), [recovery](https://github.com/GIKSN-RESEARCH/.github/pull/13), [protected rollout PR](https://github.com/GIKSN-RESEARCH/.github/pull/11) |
| `inference` | DCO, GPU evidence and RFP checks exercised on disposable drafts. [Failure](https://github.com/GIKSN-RESEARCH/inference/pull/17), [recovery](https://github.com/GIKSN-RESEARCH/inference/pull/18), [protected merge](https://github.com/GIKSN-RESEARCH/inference/pull/15), [queue validation](https://github.com/GIKSN-RESEARCH/inference/actions/runs/46439926810) |
| `ThinkGraph` | DCO and RFP checks exercised on disposable drafts. [Failure](https://github.com/GIKSN-RESEARCH/ThinkGraph/pull/21), [recovery](https://github.com/GIKSN-RESEARCH/ThinkGraph/pull/22), [protected merge](https://github.com/GIKSN-RESEARCH/ThinkGraph/pull/19), [queue validation](https://github.com/GIKSN-RESEARCH/ThinkGraph/actions/runs/46439989407) |

The effective rules on each default branch matched the reviewed definitions. Their eleven required checks use GitHub Actions integration 15368. The research repositories also retain their existing classic protection. Each repository ran a label-definition sync with its own token. The sandbox exercised deletion and restoration, and the production read-backs verified canonical definitions and preserved pre-existing label assignments.

The [rollout tracker](https://github.com/GIKSN-RESEARCH/.github/issues/3) records the final queue runs and repository read-backs. Organization-wide 2FA enforcement is reserved for the owner.

## Deferred verification

Independent fork-author verification follows when a second account participates. The approved sandbox substitute checks both rejection and recovery using the maintainer account. The research repositories retain their maintainer exemption. Protected release tags use the interim org-admin policy. Workflow-based tag creation is a Phase 4 gate. [Rollout runbook](phase-1-runbook.md)
