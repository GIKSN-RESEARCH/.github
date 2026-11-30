# GIKSN Research governance

This repository holds the org profile, shared community policies and the proposed Phase 1 governance foundation for GIKSN Research.

| Path | Purpose |
| --- | --- |
| `profile/` | Org profile |
| `CONTRIBUTING.md` and `MAINTAINERS.md` | Shared contributor and maintainer policies |
| `actions/bot/` | Bundled TypeScript action with read-only checks and guarded metadata writers |
| `config/` | Validated defaults, repository registry, labels and unapplied ruleset definitions |
| `.github/workflows/` | Central CI and reusable validation, metadata and label workflows |
| `docs/governance/` | Audit, accepted decisions, phase report and rollout runbook |

The managed repositories are `.github`, [inference](https://github.com/GIKSN-RESEARCH/inference), [ThinkGraph](https://github.com/GIKSN-RESEARCH/ThinkGraph) and the public [bot-sandbox](https://github.com/GIKSN-RESEARCH/bot-sandbox). The sandbox contains synthetic data only.

Mutations default to dry run. Live enforcement and Phase 1 acceptance remain pending until the maintainer completes the [runbook](docs/governance/phase-1-runbook.md). No App or maintainer team is configured. The research projects contain scaffolds, not working engines or runtimes.

Use Node 24:

```bash
npm ci
npm run format:check
npm run typecheck
npm test
npm run check:config
npm run check:bundle
npm audit --omit=dev --audit-level=high
```

Build changes with `npm run build` and commit `actions/bot/dist/` alongside the source. The [active governance specification](docs/governance/system-v3.md) identifies the current proposal convention and accepted rollout decisions.
