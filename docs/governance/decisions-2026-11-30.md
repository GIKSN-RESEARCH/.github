# Accepted foundation decisions

The lead maintainer accepted all five Phase 0 recommendations in the conversation on 2026-11-30 and asked to continue setup. These decisions are part of the [active governance specification](system-v3.md). The [original v2 specification](system.md) preserves the audit baseline. The [Phase 0 audit](audit-2026-11-29.md) remains a historical snapshot. References to `agents` in that snapshot mean the repository now named `ThinkGraph`.

| Decision | Accepted resolution | First delivery |
| --- | --- | --- |
| Public sandbox | Use public `bot-sandbox` with synthetic fixtures only. No customer data, credentials or research artifacts that need privacy | Phase 1 |
| Align acceptance with delivery | Move minimal sticky PR guidance and label-definition drift reporting into Phase 1. Split the interim release test from the App-only tag-creation test. App activation covers built components only | Phase 1, release tests in Phase 4 and Track B |
| Explicit writer exception | Permit a repository-scoped metrics writer with `contents: write` when Phase 4 is reviewed. Release and metrics are the only planned writer exceptions. Read-only checks and metadata writers do not get that scope | Phase 4 |
| One clock policy | Response targets use working days in Asia/Kolkata with configured holidays. Claims use calendar day 7/10, stale PRs 10/14, FCPs 7 calendar days and key rotation calendar days | Config in Phase 1, timers in later phases |
| Central profile and bootstrap | `.github` gets a TypeScript automation profile, individual CODEOWNERS and checks appropriate to its code. Linked-issue bootstrap exemption is restricted to a named maintainer, exact branch, allowed paths and expiration | Phase 1 |

## Audit reconciliation

| Finding | Resolution |
| --- | --- |
| F01 | Public sandbox created. Protection API and queue behavior still require sandbox proof |
| F02 | Phase 1 now includes minimal C7 guidance and the label-definition portion of C15. Other drift checks remain Phase 3. S18 is split into interim and App gates |
| F03 | Use workflow-token interim mode. Prove approval, rerun, bot event suppression and fork behavior in the sandbox. Do not infer live delivery from unit tests |
| F04 | Record the metrics writer exception. It is not granted in Phase 1 |
| F05 | Do not guess the GitHub Actions ruleset bypass actor. Phase 1 tag protection is org-admin-only. Phase 4 must prove a supported workflow-token path or record a Track B blocker |
| F06 | `identity.mode: actions-token` is explicit and ignores optional App credentials. `auto` supports an App later and fails closed on invalid configured credentials |
| F07 | The clock policy above is explicit. No claim or stale sweeper is deployed yet |
| F08 | Recovery uses a new signed-off branch and pull request. No force push or admin check bypass is introduced |
| F09 | The automation profile owns format, typecheck, tests, schema, bundle, dependency and workflow checks. The central bootstrap rule expires on 2026-12-14 |
| F10 | Exact note and RFP template paths and the experiment template subtree are exempt. Real numbered research artifacts are validated |
| F11 | Owned hidden markers, per-repository writer concurrency, a successful-mutation cap of 50, pagination and fail-closed API reads define the Phase 1 state contract. Duplicate delivery is tested |
| F12 | App/team adapters are unit tested and disabled. Project sync, cross-repo dashboards and other Track B components remain future construction |

No settings, rulesets or live label definitions are changed by this decision record. The maintainer applies them using the rollout runbook. Audit PR #1 was merged after these decisions were accepted.

## Live rollout amendment

The maintainer delegated repository settings and rulesets for the sandbox first, then the three production repositories after sandbox acceptance. With a single GitHub account available, the maintainer also approved testing the assigned-issue requirement on a real maintainer-authored sandbox PR. The sandbox disables its maintainer issue exemption and must demonstrate both rejection and recovery in the same bot-owned comment. Production repositories retain their configured policies. Independent fork-author behavior remains a future test when a second account participates.
