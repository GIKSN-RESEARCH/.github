# Phase 1 foundation report

Status: implementation prepared for review, rollout incomplete. Phase 2 is not started.

## Delivered in the proposed PRs

- Central TypeScript action with strict config validation, workflow-token and future App identity adapters, live maintainer resolution and a committed ncc bundle
- Required DCO, Conventional Commit title, linked-issue/testing/GPU policy, research and unsafe-scope checks
- Owned sticky guidance, guarded label-definition sync and one owned label-drift issue per repository
- Read-only PR and merge-group checks with separate trusted-base metadata workflows, explicit permissions and immutable third-party pins
- Individual CODEOWNERS, automation and Rust profiles, canonical unapplied rulesets and a manual rollout runbook
- Rust 1.85.0 MSRV declarations, unsafe-code restrictions, the unsafe-documentation lint and cargo-deny policy in both research repositories
- Public synthetic sandbox, with CPU-only fixtures and matching validation callers
- Shared contributor and maintainer policies in the central repository, with ThinkGraph's earlier policy work preserved and rollout claims corrected

## Pull requests

| Repository | Pull request |
| --- | --- |
| `.github` | [Foundation #2](https://github.com/GIKSN-RESEARCH/.github/pull/2) |
| `inference` | [Callers #11](https://github.com/GIKSN-RESEARCH/inference/pull/11) |
| `ThinkGraph` | [Callers #15](https://github.com/GIKSN-RESEARCH/ThinkGraph/pull/15) |
| `bot-sandbox` | [Synthetic foundation #1](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/1) |

## Local evidence

107 unit and API-adapter tests passed. They include S4 missing or wrongly assigned issue, S5 sign-off and bot-identity spoofing, S6 GPU paths and renames, S13 RFP decision consistency, S14 drift and definition restoration, S21 forced interim mode, S16 disabled/dry-run guards and S19 duplicate-comment delivery. API tests cover pagination, incomplete comparisons, missing files versus permission failures and truncated trees. App credentials are mocked in adapter tests and remain unused in live workflows.

Type checking, formatting, config checks and a clean bundle comparison passed locally. The pinned zizmor 1.33.1 scan found no high-severity findings after a narrow reviewed exception for the trusted-base `pull_request_target` trigger. That exception does not permit checkout or execution of PR code in a writer job. Runtime inputs are never interpolated into shell source.

Both research workspaces passed formatting, Clippy, CPU tests, documentation with warnings denied, Rust 1.85.0 and cargo-deny. Their crates remain scaffolds with zero implementation tests. Passing their CPU commands is not evidence that the planned engines or runtime work. Sandbox tests exercise only synthetic fixture functions.

A follow-up review added tests for manifest-level unsafe-lint suppression, duplicate RFP status metadata and design bullets that resemble metadata. FCP timing uses the start comment's last edit time so editing an old comment cannot backdate the period.

## Live acceptance

The first central commit `05d56bc49349ac4f71ad9029ab8cd5f0eb21b14c` passed [central CI](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46420244521) and [read-only validation](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46420244865). The Rust-only unsafe job is intentionally skipped for the automation profile. These runs confirmed that reused job contexts include their caller prefix, for example `validation / dco`, and originate from GitHub Actions integration ID 15368. The canonical rule files now use those names. Final PR checks must be green after the last pin or source change. These read-only runs do not complete the live mutation and protection scenarios. S7 requires maintainer-applied sandbox protection. Live S4/S5/S6/S13 require sandbox PRs after the foundation merges. Live sticky guidance and S14 require a reviewed dry-run opt-in. S21 must be rechecked on live writer runs. These are pending, not passes. Applicable production scenarios follow successful sandbox gates.

The audit PR was merged and the public sandbox was initialized. No production settings, rulesets, label definitions, issue-label assignments, App or team were changed by this implementation work. New sandbox default labels are GitHub defaults. The root sandbox README was initialized before protection so a base branch exists for its foundation PR.

## Deviations and deferred gates

- The static C23 workflow scan was brought forward to protect the foundation itself. CodeQL, Scorecard and live fork-hardening gates remain Phase 5
- Minimal C7 and the label-definition portion of C15 moved into Phase 1 as accepted. Broader drift remains Phase 3
- The initial central metadata workflow has no trusted-base implementation until its first merge. Its bootstrap PR cannot demonstrate new target-trigger checks. Record that limit and verify them on a follow-up PR before enforcing them
- Workspace unsafe code is `forbid` rather than `deny` to prevent crate attributes from weakening the rule. Only the explicitly allowed GPU crate manifests opt out of workspace lint inheritance
- Tag creation is org-admin-only in the prepared Phase 1 ruleset. A workflow-token bypass has not been proved. Phase 4 must prove it in the sandbox or record a Track B blocker
- Extra label definitions are reported and preserved for manual review. The bot never deletes definitions or changes issue/PR label assignments
- The metrics writer exception is accepted for Phase 4 but not implemented or granted now
- The original system v2 and Phase 0 snapshot stay unchanged. The accepted decision record amends their ambiguities and uses the canonical ThinkGraph name

See the [rollout runbook](phase-1-runbook.md) for maintainer actions and the evidence gate. Do not mark Phase 1 complete or start Phase 2 until those steps pass.

## Rollout evidence

The central foundation merged in [PR #2](https://github.com/GIKSN-RESEARCH/.github/pull/2) at `27bc6670b88ec5bafe1e2d62c53eeb072c6ed480`. The three caller PRs pin that merged revision. The production metadata workflow rejected a missing issue link and passed when the author restored the assigned issue. Comment writes were in dry run for this test. [Failure](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46430208192) and [recovery](https://github.com/GIKSN-RESEARCH/.github/actions/runs/46430349432). [Rollout issue](https://github.com/GIKSN-RESEARCH/.github/issues/3)

The [sandbox foundation](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/1) and [sandbox writer opt-in](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/2) merged. A [dry-run label preview](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430193212) left the label snapshot intact. All 11 required contexts were observed on the opt-in PR.

| Live sandbox observation | Evidence |
| --- | --- |
| S14 label sync restored the unused `area/kernels` definition with the same fields and preserved the maintainer-applied `documentation` label. Replay cleared the missing-label entry in the original drift issue | [Restoration](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430819778), [replay](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430876010), [drift issue](https://github.com/GIKSN-RESEARCH/bot-sandbox/issues/5) |
| The target metadata job initially received HTTP 403 when posting guidance. Its merged fix scopes PR write permission to trusted metadata and issue write permission to label sync. The repaired job posted the GPU finding | [Central fix](https://github.com/GIKSN-RESEARCH/.github/pull/5), [sandbox deployment](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/9), [bot comment](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/4#issuecomment-7280375088) |
| S16 kill switch suppressed a pending guidance comment while validators completed. The maintainer restored the original absent variable after verification | [Disabled writer run](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46431496786) |
| S5 rejected an unsigned commit and accepted a signed replacement. The bot named the offending commit and the repair | [Failure](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46431037959/job/141890566994), [guidance](https://github.com/GIKSN-RESEARCH/bot-sandbox/pull/8#issuecomment-7280399303), [signed replacement](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432379831/job/141895247511) |
| S6 rejected a change under the GPU path without evidence. S13 rejected an accepted RFP without a decision. Restoring the kernel fixture and changing the RFP to Draft passed both checks. The same guidance comment resolved | [Missing Decision](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430741283/job/141889520000), [repaired research](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432278539/job/141894885963), [repaired policy](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432275676/job/141895023739) |
| S21 ran the read-only checks, PR metadata and label writer with the repository workflow token. Logs confirmed interim identity and repository-visible App configuration was absent | [Checks](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432278539), [metadata](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46432275676), [label writer](https://github.com/GIKSN-RESEARCH/bot-sandbox/actions/runs/46430819778) |
