# GIKSN contribution and maintenance system, v3

The current proposal process uses **Request for Proposal (RFP)** throughout GIKSN Research. Use this revision together with the [accepted rollout decisions](decisions-2026-11-30.md) and the [Phase 1 runbook](phase-1-runbook.md). The [v2 design](system.md) supplies the remaining component and scenario definitions and preserves the original wording for the [Phase 0 audit](audit-2026-11-29.md).

| Contract | Current value |
| --- | --- |
| Contribution and Project kind | Request for Proposal (RFP) |
| Issue form | `ISSUE_TEMPLATE/rfp.yml` |
| Labels | `rfp` for a proposal and `needs-rfp` for work awaiting one |
| Proposal records | `rfps/NNNN-short-title.md` using `rfps/0000-template.md` |
| Proposal PR title | `rfp: describe the design` |
| Final comment period duration | `sla.rfp_fcp_days` in calendar days |
| Trusted decision marker | `giksn:rfp-decision` |

Use these names for new workflows, check messages, dashboards and release notes. RFPs follow the lifecycle in the [shared contribution policy](../../CONTRIBUTING.md#rfps). A renamed draft keeps its number, author, discussion link and status. When renaming existing label definitions, edit the definitions in place so assignments and issue numbers carry forward.

## Formal approvals during solo maintenance

For `.github`, `inference`, `ThinkGraph` and `bot-sandbox`, the active `review` ruleset requires zero approving reviews while there is one maintainer. Code owner approval and approval of the latest push are disabled. Both branch rulesets have empty bypass lists. Required checks, the squash merge queue, linear history, resolved conversations and protection against deleting or force-pushing the default branch continue to apply. This revises the review policy in the v2 design.

When a second maintainer joins, activate the [independent review template](../../config/ruleset-templates/review-second-maintainer.json) with the procedure in the [maintainer guide](../../MAINTAINERS.md#when-a-second-maintainer-joins).
