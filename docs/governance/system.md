# GIKSN Research: contribution and maintenance system

Design spec for the GitHub automation that runs Open Build AI. It covers every bot, workflow, ruleset and dashboard, how they fit together, and the order to build them in. It is written to be implemented by Codex, one phase at a time.

- Status: design, version 2
- Owner: lead maintainer
- Applies to: every repository in `GIKSN-RESEARCH` that is listed in `config/repos.yml` (today `inference` and `agents`)

## Deferred decisions

Two decisions are deliberately left open. The system is built so that Codex can finish almost everything without them, and taking either one later is a config change, not a rewrite.

| Decision | Until it is made (interim mode) | Becomes a hard requirement when |
| --- | --- | --- |
| **D1. Bot identity:** create the GIKSN Bot GitHub App | All automation runs as the built-in workflow token (`github-actions[bot]`), one repo at a time | You want any of: one org-wide dashboard; the org Project board; bot pull requests that run CI without a manual nudge; one bot acting across repos |
| **D2. Maintainer model:** create a `maintainers` team | Maintainers are the logins listed in config, plus anyone with admin or maintain permission on the repo | A second maintainer, reviewer or triager joins |

Both are switched through config (section 4). Every component is marked in section 7 as working now, degraded until D1, or waiting on D1. Section 17 says exactly what to build before and after each decision.

## Contents

1. Goals and principles
2. Architecture
3. Identity: workflow token now, GitHub App later
4. Configuration as code
5. Labels and Project fields
6. Lifecycles
7. Components
8. Chat commands
9. Required checks
10. Rulesets and repository settings
11. Security model
12. Reliability
13. Maintainer dashboard
14. Metrics and weekly digest
15. Releases and recognition
16. Testing
17. Rollout plan
18. Runbooks
19. Instructions for Codex

---

## 1. Goals and principles

### Goals

1. **A newcomer can go from finding an issue to a merged pull request without asking a human how.** Every step tells them what to do next.
2. **Every rule a machine can check blocks merging when broken.** No rule exists only on paper.
3. **Maintainers are held to their own targets in public.** Response times are measured and late responses are visible.
4. **Nothing silently rots.** Abandoned claims, ignored pull requests, drifted settings and failing automation all surface somewhere a maintainer looks every day.
5. **One maintainer can run it today. Ten can run it later** without redesigning anything.

### Principles

| Principle | What it means in practice |
| --- | --- |
| Humans judge, machines enforce | People decide scope, approve changes and apply labels. Automation checks rules, tracks time, assigns claims and reports. |
| Labels are human-only | Automation never adds or removes labels on issues or pull requests. Machine-managed state lives in GitHub Project fields instead. The only exception is the default labels GitHub's own issue forms apply. |
| Bots never edit contributor content | Bots don't commit to contributor branches, edit issue or pull request bodies, or rewrite files in a pull request. They comment, assign, set Project fields and report check results. |
| Config as code | All behaviour comes from versioned config files. Changing a threshold is a pull request, not a settings click. |
| One source of truth | Shared logic, docs and config live in the `.github` repository. Managed repos hold thin caller workflows and a small local config. |
| Idempotent and safe to rerun | Every job can run twice without doing anything twice. Every bot comment carries a marker so it is updated in place rather than duplicated. |
| Least privilege | Every workflow and the App get the smallest permissions that work. Untrusted code never runs with secrets. |
| Visible failure | When automation breaks, it shows up on the dashboard. It does not fail quietly. |

---

## 2. Architecture

```mermaid
flowchart LR
  subgraph Central["GIKSN-RESEARCH/.github (central)"]
    Docs["Community files<br/>CONTRIBUTING, MAINTAINERS,<br/>SECURITY, CoC, templates"]
    Config["config/<br/>defaults.yml, labels.yml, repos.yml"]
    Bot["actions/bot<br/>TypeScript action<br/>(commands, checks, sweeps)"]
    RW["Reusable workflows<br/>.github/workflows/reusable-*.yml"]
    OrgJobs["Org jobs<br/>dashboard, drift, metrics,<br/>digest, label sync"]
  end
  subgraph Repo["Managed repo (inference, agents)"]
    Local[".github/giksn.yml"]
    Callers["Thin caller workflows"]
    CI["Repo CI<br/>Rust jobs"]
    Rules["Rulesets + CODEOWNERS"]
  end
  App(("GIKSN Bot<br/>GitHub App"))
  Project[["Org Project<br/>Open Build AI"]]
  Dash[["Maintainer dashboard<br/>pinned issue in .github"]]
  Disc[["Discussions<br/>weekly digest, RFC notices"]]

  Callers --> RW --> Bot
  Bot -- reads --> Config
  Bot -- reads --> Local
  Bot -- acts as --> App
  App --> Repo
  App --> Project
  OrgJobs --> Bot
  OrgJobs --> Dash
  OrgJobs --> Disc
  CI --> Rules
```

### Pieces

- **Central repo `GIKSN-RESEARCH/.github`** holds:
  - the community health files GitHub shows on every repo
  - the shared config
  - the bot, written as one TypeScript action
  - the reusable workflows every managed repo calls
  - the org-wide scheduled jobs
- **Managed repos** hold:
  - their own CI, which is language-specific
  - a short `.github/giksn.yml` that overrides org defaults
  - CODEOWNERS and repo-specific config such as `deny.toml`
  - thin caller workflows, a few lines each, that delegate to the central reusable workflows
- **Bot identity** is resolved at run time (section 3):
  - the workflow token in interim mode
  - the GIKSN Bot GitHub App once D1 is made
- **Machine-managed state** comes from the GitHub API on every run: assignees, reviews, events and timestamps. There is no separate store.
  - Once D1 is made, the org-level Open Build AI Project mirrors that state as fields (Status, Claimed by, Waiting on), so it can be browsed as a board.
  - Labels stay human either way.
- **Maintainer dashboards:**
  - In interim mode, each managed repo has its own pinned "Maintainer dashboard" issue, rewritten every three hours.
  - Once D1 is made, a single org dashboard in the central repo aggregates them, and the per-repo ones can stay or be retired.

The diagram shows the end state. In interim mode, the dashed parts don't exist yet: the App, the org Project and the org dashboard.

### Why one TypeScript action instead of inline scripts

Inline `github-script` blocks can't be unit tested, are duplicated across repos and break silently. One action gives us:
- **Tests:** unit and integration tests.
- **Types:** typed GitHub API access through Octokit.
- **Robustness:** shared retry, throttling and marker logic.
- **Versioning:** a single tag that every repo pins.

Each workflow calls the same action with a different `task` input.

---

## 3. Identity: workflow token now, GitHub App later

### How identity is resolved

Every workflow that needs to write gets its token the same way:

```yaml
- id: app-token
  if: ${{ vars.GIKSN_BOT_APP_ID != '' }}
  uses: actions/create-github-app-token@SHA # v1
  with:
    app-id: ${{ vars.GIKSN_BOT_APP_ID }}
    private-key: ${{ secrets.GIKSN_BOT_PRIVATE_KEY }}
- uses: GIKSN-RESEARCH/.github/actions/bot@SHA # v1
  with:
    task: commands
    token: ${{ steps.app-token.outputs.token || github.token }}
    identity: ${{ vars.GIKSN_BOT_APP_ID != '' && 'app' || 'actions-token' }}
```

Inside the bot, a single `TokenProvider` exposes the token and an `identity` value of `actions-token` or `app`. Components that need App-only abilities check `identity` and degrade or skip with a logged reason (section 7). They never fail.

**Switching to the App later is three steps and no code change:**
1. Create the App.
2. Set the `GIKSN_BOT_APP_ID` org variable and the `GIKSN_BOT_PRIVATE_KEY` org secret.
3. Set `identity.mode: auto` (the default) in config.

### Limits of the workflow token in interim mode

| Limit | Effect | Interim workaround |
| --- | --- | --- |
| Events it creates don't trigger other workflows | Bot-opened pull requests (release PRs) don't start CI | The maintainer pushes an empty signed-off commit (`git commit --allow-empty -s -m "chore: run ci"`) to start CI. Dashboard shows a reminder |
| Scoped to one repository for writes | No org dashboard, no cross-repo actions | One dashboard per repo. Every scheduled job runs in each repo |
| Can read other public repos but not write to them | Central config can be read from the public `.github` repo | No workaround needed |
| No access to org Projects | No Project board | State is computed from the API. The board waits for D1 |
| Can't read admin-only settings (security features, some merge settings) | Drift detection is partial | Drift covers labels, rulesets, CODEOWNERS and required workflows. Settings drift waits for D1 |
| Can't be added as a specific ruleset bypass actor | Release tags | The `release-tags` ruleset lists the GitHub Actions integration as a bypass actor until the App replaces it |

### Why the App is still the end state

| Need | `GITHUB_TOKEN` | GitHub App |
| --- | --- | --- |
| Bot pull requests (contributor list, release PRs) trigger CI | No: events from `GITHUB_TOKEN` don't trigger workflows | Yes |
| Act across repos (dashboard, Project, drift checks) | No: scoped to one repo | Yes |
| Clear identity in comments | `github-actions[bot]` | `giksn-bot[bot]` |
| Its own rate limit | Shared per repo | Separate, higher |
| Can be named in ruleset bypass lists (release tags) | No | Yes |

### App configuration (when D1 is made)

- **Name:** GIKSN Bot. Owner: the `GIKSN-RESEARCH` org. Installed on: the central repo and every managed repo, chosen as "Only select repositories".
- **Webhooks:** off. The App is only used to mint tokens inside Actions; it never receives events directly.

| Permission | Level | Used for |
| --- | --- | --- |
| Repository: Issues | Read and write | Comments, assignment, dashboard issue |
| Repository: Pull requests | Read and write | Comments, review requests, contributor and release PRs |
| Repository: Contents | Read and write | Release PRs and contributor list PRs (always through pull requests, never direct pushes) |
| Repository: Checks | Read and write | Detailed check summaries |
| Repository: Actions | Read and write | Rerunning failed checks on `/retest` |
| Repository: Administration | Read | Drift detection on settings and rulesets |
| Repository: Metadata | Read | Required |
| Repository: Discussions | Read and write | Weekly digest, RFC notices |
| Organization: Members | Read | Maintainer and team lookups |
| Organization: Projects | Read and write | Open Build AI Project fields |

The App deliberately has no Administration **write** permission. Settings and rulesets change through reviewed runbooks, not through the bot.

### Secrets

- **Org variable `GIKSN_BOT_APP_ID`.**
- **Org secret `GIKSN_BOT_PRIVATE_KEY`:** visible only to the selected repos.
- **Token per job:** each job mints a short-lived token with `actions/create-github-app-token`, scoped to the repos it needs.
- **Key rotation:** every 90 days. The dashboard shows the key's age and turns red at 80 days.

---

## 4. Configuration as code

### `config/defaults.yml` (central)

```yaml
version: 1
enabled: true                 # org-wide kill switch for all mutations
dry_run: false                # log intended actions without performing them
timezone: Asia/Kolkata        # working days are counted in this zone

identity:
  mode: auto                  # auto: App if GIKSN_BOT_APP_ID is set, else workflow token
                              # actions-token: force interim mode even if the App exists

maintainers:
  source: config              # config (interim, D2 open) | team (after D2)
  logins: ["<github-handle>"] # used when source is config
  include_repo_admins: true   # also treat users with admin or maintain permission as maintainers
  team: maintainers           # used when source is team (needs the App to read team membership)

claims:
  claimable_labels: ["help wanted", "good first issue"]
  first_timer_label: "good first issue"
  blocked_label: "blocked"
  max_open_per_user: 2
  warn_after_days: 7
  release_after_days: 10

sla:
  triage_working_days: 3
  first_response_working_days: 3
  rereview_working_days: 2
  rfc_fcp_days: 7

stale_prs:
  warn_after_days: 10          # days of author silence after changes were requested
  close_after_days: 14

policy:
  require_linked_issue: true
  exempt_label: "small-fix"
  testing_heading: "How it was tested"
  gpu_heading: "GPU results"
  gpu_paths: []                # overridden per repo
  max_mutations_per_run: 50    # safety cap for sweeps

welcome:
  enabled: true

digest:
  enabled: true
  discussion_category: "Announcements"
  day: friday
```

### `config/repos.yml` (central): the list of managed repos and their expected state

```yaml
repos:
  - name: inference
    required_checks: [fmt, clippy, test, docs, msrv, deny, unsafe-scope, research, dco, title, policy]
    discussions: true
  - name: agents
    required_checks: [fmt, clippy, test, docs, msrv, deny, unsafe-scope, research, dco, title, policy]
    discussions: true
expected_settings:
  allow_squash_merge: true
  allow_merge_commit: false
  allow_rebase_merge: false
  delete_branch_on_merge: true
  allow_auto_merge: false
  web_commit_signoff_required: true
  has_wiki: false
  secret_scanning: enabled
  secret_scanning_push_protection: enabled
  private_vulnerability_reporting: true
  default_workflow_permissions: read
expected_rulesets: [integrity, review, release-tags]
```

### `config/labels.yml` (central)

This holds label definitions only. Section 5 lists them. The label sync job keeps every managed repo's label set matching this file. Applying labels to issues stays human-only.

### `.github/giksn.yml` (per managed repo)

```yaml
version: 1
policy:
  gpu_paths: ["crates/kernels/**", "crates/gpu/**"]   # empty in agents
unsafe:
  allowed_crates: [kernels, gpu]                      # [] in agents
areas:                                                # used to fill the Project "Area" field
  model: ["crates/model/**"]
  kernels: ["crates/kernels/**"]
  gpu: ["crates/gpu/**"]
  engine: ["crates/engine/**"]
  server: ["crates/server/**"]
  bench: ["crates/bench/**"]
  research: ["research/**"]
  rfc: ["rfcs/**"]
```

The bot merges three layers: defaults, then repo overrides, then a repo variable `GIKSN_BOT_DISABLED`. Setting that variable to `true` stops all mutations in that repo immediately.

The config schema is validated with JSON Schema in the central repo's CI. An invalid config fails the pull request that introduces it.

---

## 5. Labels and Project fields

### Labels (human-applied)

| Group | Labels | Meaning |
| --- | --- | --- |
| Type | `bug`, `enhancement`, `documentation`, `research`, `experiment`, `rfc` | What kind of work it is |
| Intake | `needs-triage` | Not yet reviewed by a maintainer. Applied by issue forms |
| Claimability | `help wanted`, `good first issue` | Open for contributors to claim |
| Constraints | `blocked`, `needs-rfc`, `no-gpu-needed`, `gpu-required` | What stands in the way or what is needed |
| Exemption | `small-fix` | Trivial fix exempt from the linked-issue rule |
| Area | `area/*` per repo | Which part of the codebase |

### Project fields (machine-managed, after D1)

The workflow token can't write to org Projects, so the board is built only after D1. Nothing before it depends on the board: the dashboard, the SLA tracker and the sweepers compute the same state directly from the API on every run. Build the board as a mirror of that computed state, never as its source.

| Field | Type | Values | Set by |
| --- | --- | --- | --- |
| Status | Single select | Triage, Ready, Claimed, In progress, In review, Changes requested, Approved, Blocked, Done, Closed | Bot, from events |
| Claimed by | Text | GitHub login | Bot, on `/claim` and release |
| Claimed at | Date | | Bot |
| Waiting on | Single select | Maintainer, Author, Nobody | Bot |
| Waiting since | Date | | Bot |
| Area | Single select | From `areas` in `giksn.yml` | Bot, from changed paths and the issue's area label |
| Kind | Single select | Code, Research note, Experiment, RFC, Docs, Chore | Bot, from changed paths and PR title type |
| FCP ends | Date | | Bot, on `/fcp` |
| Repo | Built in | | GitHub |

### Views

| View | Shows |
| --- | --- |
| Board | Columns by Status |
| Maintainer inbox | Waiting on is Maintainer, sorted by Waiting since |
| Good first issues | Ready items carrying `good first issue` |
| RFCs | Kind is RFC, with FCP ends |

---

## 6. Lifecycles

### Issue

```mermaid
stateDiagram-v2
  [*] --> Triage: opened (form adds needs-triage)
  Triage --> Ready: maintainer adds help wanted or good first issue
  Triage --> MaintainerOwned: maintainer assigns themselves
  Triage --> Blocked: maintainer adds blocked or needs-rfc
  Triage --> Closed: not planned or duplicate
  Ready --> Claimed: /claim accepted
  Claimed --> InProgress: linked draft PR opened
  Claimed --> Ready: /unclaim or released after 7+3 idle days
  InProgress --> InReview: linked PR marked ready
  InReview --> Done: linked PR merged (Closes #n)
  InReview --> InProgress: PR converted to draft
  Blocked --> Ready: blocker resolved, maintainer removes label
  Done --> [*]
  Closed --> [*]
```

### Pull request

```mermaid
stateDiagram-v2
  [*] --> Draft: opened as draft
  [*] --> Checks: opened ready
  Draft --> Checks: marked ready
  Checks --> WaitingReview: all required checks pass
  Checks --> FixChecks: a required check fails (sticky comment explains)
  FixChecks --> Checks: author pushes
  WaitingReview --> ChangesRequested: maintainer requests changes
  WaitingReview --> Approved: code owner approves
  ChangesRequested --> WaitingReview: author pushes and re-requests
  ChangesRequested --> ClosedStale: author silent 14 days
  Approved --> MergeQueue: maintainer adds to merge queue
  MergeQueue --> Merged: queue checks pass
  MergeQueue --> Approved: queue checks fail
  Merged --> [*]
  ClosedStale --> [*]
```

The `Waiting on` field flips on every transition:
- Maintainer in WaitingReview, and in MergeQueue until merged.
- Author in FixChecks and ChangesRequested.

Review SLAs measure Maintainer time only.

### RFC

```mermaid
stateDiagram-v2
  [*] --> Proposal: RFC form issue
  Proposal --> Draft: RFC pull request opened (Status: Draft)
  Draft --> FCP: maintainer runs /fcp
  FCP --> Decision: 7 days pass (bot reminds)
  Decision --> Accepted: /accept reason, file updated, merged
  Decision --> Rejected: /reject reason, file updated, merged
  FCP --> Draft: substantial change, maintainer runs /fcp cancel
  Accepted --> [*]
  Rejected --> [*]
```

The bot never edits the RFC file. `/accept` and `/reject` post the decision. The `research` check then requires the file's `Status` and `Decision` lines to match before merge.

---

## 7. Components

Each component is a `task` in the bot action, run by a workflow. The "Required" column says whether its check blocks merging.

The "Before D1" column says what happens in interim mode:
- **Full:** works completely with the workflow token.
- **Degraded:** works per repo with a stated limitation, and upgrades automatically once the App exists.
- **After D1:** not built until the App exists.

| # | Component | Trigger | Required | Before D1 | Does |
| --- | --- | --- | --- | --- | --- |
| C1 | Repo CI | `pull_request`, `merge_group`, push to `main` | Yes | Full | fmt, clippy, test, docs, msrv, deny |
| C2 | Research validator | `pull_request`, `merge_group` | Yes | Full | Validates notes, experiments and RFCs, including RFC status and decision consistency |
| C3 | Unsafe scope | `pull_request`, `merge_group` | Yes | Full | Unsafe code only in allowed crates, from `giksn.yml` |
| C4 | DCO | `pull_request`, `merge_group` | Yes | Full | Every non-merge commit has a `Signed-off-by` matching its author email. Skipped for bots |
| C5 | Title | `pull_request_target` | Yes | Full | Conventional Commits title |
| C6 | Policy | `pull_request_target` | Yes | Full | Linked issue assigned to the author; testing section filled; GPU results section filled when GPU paths change; target branch is `main` |
| C7 | Sticky guidance | Same run as C4 to C6 | No | Full | One comment per PR listing every failing rule and the exact fix, updated in place and marked resolved when all pass |
| C8 | Commands | `issue_comment` | No | Full | Section 8. Maintainer checks use the resolver in section 8 |
| C9 | Welcome | `issues` and `pull_request_target` opened by a first-time contributor | No | Full | One friendly comment per person per repo with the next steps |
| C10 | Project sync | Issue, PR, review and merge events | No | After D1 | Mirrors computed state into Project fields |
| C11 | Claim sweeper | Daily | No | Full | Warns after 7 idle days, releases after 3 more |
| C12 | Stale PR sweeper | Daily | No | Full | Author silent 10 days after changes requested: reminder. 14 days: closes with a reopen note. Never touches PRs waiting on a maintainer |
| C13 | SLA tracker | Every 3 hours on weekdays | No | Full | Computes working-day waits. Posts one apology on PRs past the first-response target. Feeds the dashboard |
| C14 | Maintainer dashboard | Every 3 hours | No | Degraded: one dashboard issue per repo | Rewrites the pinned dashboard issue (section 13). After D1, also writes the org dashboard |
| C15 | Drift detector | Daily | No | Degraded: labels, rulesets, CODEOWNERS and workflows only | Compares live state with `config/`. Opens or updates one "Governance drift" issue per repo. After D1, also covers settings and security features, and moves to one org issue |
| C16 | Label sync | On change to `config/labels.yml`, and weekly | No | Full: each repo syncs its own labels from the central file | Creates and updates label definitions. Never deletes a label that is in use without listing it on the drift issue first |
| C17 | RFC clock | Daily | No | Full | Posts a reminder when an FCP ends. Lists due decisions on the dashboard |
| C18 | Contributor credits | Weekly | No | Degraded: credits go into the weekly digest only | After D1, opens a weekly bot PR updating `CONTRIBUTORS.md` that runs CI on its own |
| C19 | Release | Push to `main` | No | Degraded: release PRs need an empty signed-off commit from a maintainer to start CI | release-plz opens or updates a release PR with a changelog that credits authors. Merging it creates the tag and GitHub release |
| C20 | Weekly digest | Friday | No | Full: one Discussions post per repo | After D1, one combined org post |
| C21 | Metrics | Weekly | No | Degraded: snapshot stored in each repo's `metrics` branch | After D1, one snapshot in the central repo |
| C22 | Advisory watch | Daily | No | Full | Runs `cargo deny check advisories` on `main` and opens an issue for any new advisory |
| C23 | Workflow security | `pull_request` touching `.github/` | Yes, in the central repo | Full | Runs zizmor on workflow files. Fails on high-severity findings |
| C24 | Code scanning | Push to `main` and weekly | No | Full | CodeQL for GitHub Actions workflows, and for Rust where supported. OpenSSF Scorecard |
| C25 | Merge queue | Ruleset | Yes | Full | Re-runs the required checks on the merged result before anything lands on `main` |

Of 25 components, 19 work fully before D1, 5 work in a reduced per-repo form, and only the Project board waits entirely.

### C6 Policy check: exact rules

All of the following must hold unless the author is a bot:

1. **Testing section.** The body has a `## How it was tested` section with at least 10 characters of content, ignoring HTML comments.
2. **Linked issue.** The body links an issue with `Closes`, `Fixes`, `Resolves` or `Refs #n`, unless the author is a maintainer or the PR has `small-fix`. The issue exists, is an issue and not a pull request, and is assigned to the PR author.
3. **GPU results.** If any changed file matches `policy.gpu_paths`, the body has a `## GPU results` section with at least 20 characters. The section should contain the output and the hardware.
4. **Base branch.** The PR targets the default branch.

On failure, the check summary and the sticky comment list each broken rule, why it exists and the exact fix. For example: "Comment /claim on #12, then edit this description."

### C7 Sticky guidance comment format

```markdown
<!-- giksn:guidance -->
### Before this can be reviewed

- [ ] **Sign off your commits.** Commit abc1234 has no `Signed-off-by` line. Run `git rebase --signoff main` and push.
- [x] Title follows Conventional Commits
- [ ] **Claim the linked issue.** #12 is not assigned to you. Comment `/claim` on #12.

This comment updates itself as you push. Full policy: CONTRIBUTING.md
```

When every item passes, the comment collapses to a single line: "All contribution checks pass. A maintainer will review this within 3 working days."

---

## 8. Chat commands

Commands are comments that start with `/`. One command per comment, first line only. Unknown commands get a short reply listing the valid ones.

| Command | Where | Who | Effect |
| --- | --- | --- | --- |
| `/claim` | Issue | Anyone | Assigns the issue if the claim rules pass (section 7, C11 and CONTRIBUTING). After D1, also sets Project Status to Claimed |
| `/unclaim` | Issue | The assignee | Releases the issue. After D1, Project Status goes back to Ready |
| `/assign @user` | Issue | Maintainer | Assigns regardless of claim limits, for mentoring or reassignment |
| `/release @user` | Issue | Maintainer | Releases someone's claim with a polite comment |
| `/help` | Issue or PR | Anyone | Lists the commands available to the commenter and links CONTRIBUTING |
| `/retest` | PR | PR author or maintainer | Reruns failed required checks once per hour, to absorb flaky infrastructure |
| `/review` | PR | PR author | Re-requests review from code owners after addressing comments. Flips Waiting on to Maintainer |
| `/fcp` | RFC PR | Maintainer | Starts the final comment period: posts a notice on the PR and in Discussions with the end date, recorded in a marker comment. After D1, also sets the FCP ends field |
| `/fcp cancel` | RFC PR | Maintainer | Cancels the period after a substantial change |
| `/accept <reason>` | RFC PR | Maintainer | Posts the decision. The author or maintainer then updates `Status: Accepted` and the `Decision:` line. The `research` check enforces this |
| `/reject <reason>` | RFC PR | Maintainer | Same, for `Rejected` |

### Permission resolution

- **Maintainer:** decided by a single `MaintainerResolver`, checked live on every command and never cached.
  - **Before D2** (`maintainers.source: config`): a login listed in `maintainers.logins`, or, when `include_repo_admins` is true, a user with admin or maintain permission on the repo.
  - **After D2** (`maintainers.source: team`): a member of the `maintainers` team. Reading team membership needs the App, so `source: team` requires D1 as well. If it is set without the App, the bot falls back to the config list and reports it on the dashboard.
- **Assignee and author:** compared on lowercased login.
- **Refusals:** a command from someone without permission gets a one-line explanation and no other effect.

### Abuse protection

- `/retest` is limited per PR per hour.
- Commands from accounts younger than 7 days with no prior activity in the org are accepted only for `/help` and `/claim`.
- Commands on locked issues are ignored.

---

## 9. Required checks

| Check | Source | Runs on | Notes |
| --- | --- | --- | --- |
| `fmt` | Repo CI | `pull_request`, `merge_group` | |
| `clippy` | Repo CI | Same | `-D warnings`, with `undocumented_unsafe_blocks` denied |
| `test` | Repo CI | Same | CPU only. GPU tests never run in hosted CI |
| `docs` | Repo CI | Same | `RUSTDOCFLAGS=-D warnings` |
| `msrv` | Repo CI | Same | `RUSTUP_TOOLCHAIN` set to `rust-version` |
| `deny` | Repo CI | Same | Licences, advisories, bans and sources |
| `unsafe-scope` | Bot C3 | Same | |
| `research` | Bot C2 | Same | |
| `dco` | Bot C4 | Same | |
| `title` | Bot C5 | `pull_request_target`, `merge_group` (passes) | |
| `policy` | Bot C6 | `pull_request_target`, `merge_group` (passes) | |

Every required workflow listens to `merge_group` so the merge queue can run it. Jobs that only make sense on pull requests (`title`, `policy`) report success immediately on `merge_group` events, so they can stay required.

---

## 10. Rulesets and repository settings

Rulesets are repository-level, so this works on the free plan. The drift detector keeps them identical across repos.

| Ruleset | Target | Bypass | Rules |
| --- | --- | --- | --- |
| `integrity` | Default branch | Nobody | Require a pull request (0 approvals), every required check, merge queue (squash), linear history, conversation resolution, no force push, no deletion |
| `review` | Default branch | Org admins, pull requests only | 1 approval from a code owner, given after the last push. Stale approvals dismissed on push |
| `release-tags` | Tags `v*` | Before D1: the GitHub Actions integration and org admins. After D1: the GIKSN Bot App and org admins | Only the bypass actors can create, update or delete release tags |

While the GitHub Actions integration is a bypass actor on `release-tags`, any workflow with `contents: write` could create a release tag. To keep that safe before D1:
- only the release workflow has `contents: write`, and the drift detector flags any other workflow that asks for it
- `.github/` is code-owned by maintainers, so no one can add such a workflow without approval

### CODEOWNERS before and after D2

- **Before D2:** CODEOWNERS lists individual logins.
- **After D2:** it lists `@GIKSN-RESEARCH/maintainers`, and area teams as they form.

The drift detector checks that every CODEOWNERS entry resolves to a user or team with write access.

### Solo-maintainer note

The `review` bypass lets the lead maintainer merge their own pull requests while they are the only maintainer. Checks still apply because `integrity` has no bypass, and every bypass is logged. When a second maintainer joins, remove that bypass in the same pull request that adds them to `MAINTAINERS.md`.

### Repository settings

These are checked daily by C15. The expected values are in `config/repos.yml`:
- squash merge only, with the PR title and body as the commit
- branches deleted on merge, no auto-merge
- web commit sign-off required
- secret scanning and push protection on
- Dependabot alerts and security updates on
- private vulnerability reporting on
- default workflow token read-only, and Actions can't approve pull requests
- first-time contributors' workflows need approval
- wiki off

### Org settings

- 2FA required for all members.
- Base permission: read.
- Members can't create repositories.
- Org-wide interaction limits are available as an emergency control (runbook R2).

---

## 11. Security model

### Trust boundaries

| Event | Code that runs | Token and secrets | Rules |
| --- | --- | --- | --- |
| `pull_request` from a fork | PR code | Read-only token, no secrets | All build and validation checks run here. Never mint the App token in these jobs |
| `pull_request_target` | Base branch workflow and the central action only | App token available | Never check out or execute PR code. Read PR metadata and file lists through the API only. Pass untrusted text through environment variables, never interpolated into `run:` |
| `issue_comment` | Central action | App token | Treat comment text as data. Parse with a strict grammar. Look permissions up live |
| `merge_group` | Merged code from approved PRs | Read-only token | Same jobs as `pull_request` |
| `schedule` | Central action | App token | Mutations capped per run |

### Hardening

- **Action pinning:** every third-party action is pinned to a full commit SHA with the version in a comment, and Dependabot keeps the pins current.
- **Bot version:** managed repos pin the central bot action and reusable workflows by tag and SHA.
- **CODEOWNERS:** `.github/**`, `config/**` and `actions/**` are code-owned by maintainers in every repo, so workflow changes always need maintainer approval.
- **Workflow scanning:** zizmor runs on every workflow change, and CodeQL scans the workflow files.
- **First-time contributors:** their workflow runs need maintainer approval.
- **App limits:** the App has no Administration write, so a stolen App key can't change rulesets or settings.
- **Key rotation:** every 90 days, with immediate rotation if exposure is suspected (runbook R3).
- **Secrets scope:** secrets are org-scoped to selected repos only. No personal access tokens are used anywhere.
- **Dependencies:** cargo-deny gates them. Advisory watch C22 catches new advisories on code that is already merged.

### GPU testing and security

There is no self-hosted GPU runner in this design. A self-hosted runner attached to a public repository can be made to run untrusted code from pull requests, which on a personal laptop means a compromised laptop. GPU evidence comes from contributors and maintainers running tests locally or on Kaggle and pasting results, enforced by the `GPU results` rule in C6.

If a GPU runner is added later, it must meet all of these:
- it runs only on a maintainer `/gpu-test` command after code review
- each run gets a fresh, ephemeral VM or container
- it holds no credentials
- it sits on an isolated network

---

## 12. Reliability

- **Idempotency:**
  - Every bot comment starts with a marker, `<!-- giksn:<kind>:<key> -->`, and is edited in place rather than reposted.
  - Every assignment and Project update checks current state before acting.
- **Concurrency:** each workflow uses a concurrency group per issue or PR, so two events can't race on the same item. Sweeps use one group per repo.
- **API resilience:** Octokit retry and throttling plugins handle secondary rate limits and 5xx errors with backoff. Sweeps paginate fully and stop at `max_mutations_per_run`, finishing on the next run.
- **Kill switches:**
  - `enabled: false` in `defaults.yml` stops everything.
  - The repo variable `GIKSN_BOT_DISABLED=true` stops one repo.
  - `dry_run: true` logs intended actions without performing them.
- **Observability:**
  - Every run writes a structured summary: what it saw, what it changed, what it skipped and why.
  - Failed scheduled runs appear in the dashboard's Automation health section, read from the Actions API.
- **Fail-safe defaults:**
  - Non-required automations never block merging.
  - If the bot can't reach config, it does nothing and reports it. It never falls back to guessed values.
- **Time:**
  - All durations use the configured time zone and count working days Monday to Friday.
  - Public holidays can be listed in config to skip them.

---

## 13. Maintainer dashboard

**Before D1:** each managed repo has a pinned issue titled **Maintainer dashboard**, rewritten by C14 every three hours, covering that repo.

**After D1:** C14 also writes one org dashboard in `GIKSN-RESEARCH/.github` that aggregates every managed repo. The per-repo dashboards can stay or be retired.

Sections in both:

1. **Needs a first response:** contributor PRs waiting on a maintainer, oldest first, with working days waited. Rows past target are marked overdue.
2. **Needs a re-review:** PRs where the author pushed after changes were requested and re-requested review.
3. **Needs triage:** issues with `needs-triage`, oldest first.
4. **RFC decisions due:** RFCs whose final comment period has ended.
5. **Claims about to expire:** claims in their warning window, so a maintainer can nudge personally.
6. **Main branch health:** last CI result on `main` per repo, and open Dependabot and advisory alerts.
7. **Governance:**
   - a link to the drift issue if one is open
   - pending ruleset changes
   - the bot identity in use (`actions-token` or `app`)
   - the maintainer source (`config` or `team`)
   - after D1, the App key's age
   - **release PRs waiting for a CI nudge**, before D1
8. **Automation health:** scheduled workflows that failed in the last 24 hours, with links.
9. **This week:** PRs merged, median time to first response, new contributors.

Empty sections show a single "Nothing waiting" line, so a clean dashboard is obviously clean.

---

## 14. Metrics and weekly digest

### Metrics (C21), weekly snapshot

| Metric | Definition |
| --- | --- |
| Time to first response | Working days from a PR becoming ready to the first maintainer review or comment. p50 and p90 |
| Time to merge | Working days from ready to merged. p50 and p90 |
| SLA breaches | Contributor PRs that waited past the first-response target this week |
| Merged contributions | Merged PRs, by kind: code, research, experiment, RFC, docs |
| New contributors | Authors whose first PR merged this week |
| Returning contributors | Authors with a second or later merged PR this week |
| Claim outcomes | Claims made, completed (PR merged), released by the author, released by the sweeper |
| Open queue | Items waiting on a maintainer at snapshot time |

Snapshots are JSON files on the `metrics` branch of the central repo. That branch is outside the default-branch rulesets, written only by the App and append-only. The digest and dashboard read from it.

### Weekly digest (C20)

A Discussions post in Announcements every Friday:
- what merged this week, with author credits
- new contributors, welcomed by name
- the three oldest open good first issues
- RFCs in their final comment period
- the week's time-to-first-response figure

It is short, factual and links back to the issues.

---

## 15. Releases and recognition

- **Releases:**
  - release-plz runs on every push to `main` and keeps one open release PR per repo, with version bumps and a changelog generated from Conventional Commit titles.
  - The changelog template, using git-cliff, adds the author of each entry and a "New contributors" section.
  - A maintainer merges the release PR. release-plz, acting as the App, then creates the tag and GitHub release. The `release-tags` ruleset lets only the App and admins do this.
  - Publishing to crates.io stays off until a crate is ready. `publish = false` in the workspace means nothing ships by accident.
- **Contributor credits (C18):**
  - A weekly bot PR updates `CONTRIBUTORS.md` in each repo, grouped by kind: code, research, experiments, RFCs, reviews.
  - Reviews count, because reviewing is work.
- **Thanks:** first merged contributions get a thank-you in the merge comment, posted by the maintainer and prompted by a dashboard reminder. The bot doesn't post thanks: thanks from a person means more.

---

## 16. Testing

### Unit tests

The bot has vitest tests for every task, built on recorded API fixtures. Required coverage:
- every command, including every refusal path
- every policy rule, including edge cases: an empty body, an HTML-comment-only section, a linked issue that turns out to be a pull request, case differences in logins
- working-day arithmetic, including weekends, holidays and time-zone boundaries
- marker update in place versus create
- the mutation cap and dry-run mode

### Integration sandbox

A private repository, `GIKSN-RESEARCH/bot-sandbox`, is configured exactly like a managed repo. A scripted end-to-end suite runs there on every release of the bot. It creates real issues and PRs from a second test account and asserts outcomes.

### Acceptance scenarios

These must all pass before a phase is called done:

| # | Scenario | Expected |
| --- | --- | --- |
| S1 | A first-timer comments `/claim` on a good first issue | Assigned. Reply states the 7-day rule. After D1, Project Status is Claimed |
| S2 | Same user claims a third issue while holding two | Refused with the reason. No assignment |
| S3 | A user with a merged PR claims a good first issue | Refused and pointed to help wanted |
| S4 | A PR with no linked issue | `policy` fails. The sticky comment names the fix |
| S5 | A PR with an unsigned commit | `dco` fails. The sticky comment gives the rebase command |
| S6 | A PR changes `crates/kernels/` without a GPU results section | `policy` fails |
| S7 | A direct push to `main` by an admin | Rejected by `integrity` |
| S8 | A claim idle 7 days, then 10 | Warning comment, then release. Status back to Ready |
| S9 | A ready contributor PR with no response for 3 working days | Listed on the dashboard as overdue. One apology comment posted, never two |
| S10 | Changes requested and the author silent 14 days | Reminder at 10 days, closed at 14 with a reopen note |
| S11 | A PR waiting on a maintainer for 30 days | Never closed by the stale sweeper |
| S12 | `/fcp` on an RFC, then 7 days pass | Notice in Discussions. Reminder on the PR. Listed under decisions due |
| S13 | An RFC marked Accepted without a Decision line | `research` fails |
| S14 | A label is deleted by hand | The drift issue lists it. The next label sync restores it |
| S15 | A ruleset bypass list is edited by hand | The drift issue lists the difference |
| S16 | `GIKSN_BOT_DISABLED=true` is set | No comments, assignments or Project changes in that repo. Runs log "disabled" |
| S17 | A fork PR edits a workflow to print secrets | Doesn't run without approval. zizmor flags it. No secret is exposed |
| S18 | The release PR is merged | The tag is created by the App. A manual tag push by a non-admin is rejected |
| S19 | The same webhook event is delivered twice | One comment and one assignment, never two |
| S20 | The GitHub API returns secondary rate limits during a sweep | Backoff and retry. The run completes or stops at the cap and resumes next run |
| S21 | No App variable is set (interim mode) | Every Full component works. Degraded components log their limitation and still complete. Nothing errors because the App is missing |
| S22 | The App variable and secret are added in the sandbox, with no code change | The next runs act as `giksn-bot[bot]`. The Project board, org dashboard and contributor PRs come alive |
| S23 | `maintainers.source: team` without the App | Falls back to the config list and reports the misconfiguration on the dashboard |
| S24 | A login in `maintainers.logins` runs `/assign` | Allowed. A non-listed user without admin or maintain permission is refused |

---

## 17. Rollout plan

Each phase is a set of pull requests. A phase is done only when its scenarios pass in the sandbox and then in production.

### Track A: build now, in interim mode

Phases 0 to 5 need neither D1 nor D2. Build every component in its interim form, with the App and team code paths written and unit-tested but switched off by config.

| Phase | Builds | Scenarios |
| --- | --- | --- |
| 0. Audit | A read-only report of what exists today in `.github`, `inference` and `agents`: workflows, settings, rulesets, labels, CODEOWNERS, issues and their labels. A plan for reconciling each one with this spec. **No changes in this phase** | none |
| 1. Foundation | Central repo layout; config files and schema; `TokenProvider` and `MaintainerResolver` with both modes; label sync C16; CODEOWNERS with individual logins; rulesets with the interim `release-tags` bypass; required checks C1 to C6 wired, with merge queue | S4, S5, S6, S7, S13, S14, S21 |
| 2. Contributor flow | Commands C8; claim sweeper C11; welcome C9; sticky guidance C7 | S1, S2, S3, S8, S16, S19, S24 |
| 3. Maintainer flow | SLA tracker C13; per-repo dashboards C14; stale PRs C12; per-repo drift C15; RFC clock C17 | S9, S10, S11, S12, S15, S23 |
| 4. Recognition and releases | release-plz C19 with the CI-nudge reminder; credits in the digest C18; per-repo metrics C21; per-repo digest C20 | S18 |
| 5. Hardening | zizmor C23; CodeQL and Scorecard C24; advisory watch C22; chaos tests in the sandbox; runbooks rehearsed | S17, S20 |

At the end of Track A, the whole contributor and maintainer system runs with enforced rules and public review targets. What's missing is cosmetic or cross-repo:
- the Project board
- one org-wide dashboard
- release PRs that start CI on their own
- settings drift

### Track B: switch-overs, when the decisions are made

| Step | Trigger | Work | Scenarios |
| --- | --- | --- | --- |
| B1. Adopt the App (D1) | Any condition in "Deferred decisions" becomes true | Maintainer creates the App with the permissions in section 3 and sets the org variable and secret. Codex then builds C10 (Project sync and board), the org dashboard and org drift, and switches C18 to bot PRs, C20 to one org post and C21 to the central repo. It also replaces the GitHub Actions bypass on `release-tags` with the App | S22, then every Track A scenario again |
| B2. Adopt the team (D2) | A second maintainer, reviewer or triager joins. Requires B1 | Maintainer creates the `maintainers` team. Codex sets `maintainers.source: team`, moves CODEOWNERS to team handles and removes the admin bypass from `review` (runbook R6) | S23 inverted (team source works), S24 with team membership |

### Update the docs as you go

Update `CONTRIBUTING.md` and `MAINTAINERS.md` in the same pull request that ships each behaviour, so the docs never describe something that doesn't exist yet.

---

## 18. Runbooks

These live in `MAINTAINERS.md` under "Runbooks" once written.

| # | Situation | Steps |
| --- | --- | --- |
| R1 | The bot misbehaves | 1. Set `GIKSN_BOT_DISABLED=true` on the affected repo, or `enabled: false` org-wide.<br>2. Read the run summaries.<br>3. Fix in the sandbox first.<br>4. Release a patch.<br>5. Re-enable.<br>6. Write a short post-incident note in the central repo. |
| R2 | Spam wave | 1. Set an org interaction limit to "existing users" for 24 hours.<br>2. Hide the spam and block the accounts.<br>3. Lift the limit.<br>4. Note it on the dashboard. |
| R3 | App key exposure | 1. Generate a new key and update the org secret.<br>2. Delete the old key.<br>3. Review the App's recent activity in the audit log.<br>4. Rotate any affected secrets. |
| R4 | A bad merge on `main` | Revert through a pull request (`revert:` title) that goes through the merge queue like anything else. |
| R5 | Locked out by a ruleset | 1. An org owner temporarily sets the ruleset to "evaluate", which is audit-logged.<br>2. Fix.<br>3. Set it back to active.<br>4. Open a post-incident issue. |
| R6 | Adding a maintainer | This is the point where D2 becomes a hard requirement, so do Track B step B2 first, and B1 if it isn't done yet.<br>1. Add them to the `maintainers` team, `MAINTAINERS.md` and CODEOWNERS.<br>2. Remove the admin bypass from `review` in the same pull request.<br>3. Announce in Discussions. |
| R7 | Adding a managed repo | 1. Add it to `config/repos.yml`.<br>2. Add the caller workflows, `giksn.yml` and CODEOWNERS.<br>3. After D1, install the App on it.<br>4. Run drift and label sync.<br>5. Create the rulesets from the canonical JSON in `config/rulesets/`. |
| R8 | A contributor disputes an automated action | A maintainer can always override the bot: `/assign`, `/release`, reopening a closed PR. Overrides are never reversed by the bot, because markers record the manual action. |

---

## 19. Instructions for Codex

1. **Work phase by phase,** in the order in section 17. Do not start a phase until the previous one's scenarios pass.
2. **Start with Phase 0.** Write the audit report as `docs/governance/audit-<date>.md` in the central repo, open it as a pull request and stop for review. Make no changes to settings, rulesets or labels in Phase 0.
3. **Build all of Track A in interim mode.**
   - Don't create a GitHub App or a team, and don't ask for them.
   - Write the App and team code paths behind `TokenProvider` and `MaintainerResolver`, and cover them with unit tests, but keep them switched off by config.
   - If a task in Track A seems to need the App or a team, use the interim workaround in sections 3, 7 and 10. If none fits, record it in the phase report as a blocker for Track B. Don't invent another workaround.
4. **Start Track B only when the maintainer says D1 or D2 has been made,** in the conversation.
5. **Everything goes through pull requests.** Settings, rulesets and the App configuration are changed only by the maintainer following the runbook text you produce, unless the maintainer explicitly says otherwise in the conversation.
6. **Build the bot in `actions/bot`:**
   - TypeScript with strict mode and Octokit, plus the retry and throttling plugins
   - vitest tests
   - bundled with ncc into a committed `dist/`, with a CI check that `dist/` is up to date
   - one entry point with a `task` input
7. **Workflows:**
   - Reusable workflows live in the central repo under `.github/workflows/reusable-*.yml`.
   - Managed repos call them in thin caller files.
   - Pin every third-party action to a commit SHA with the version in a comment.
8. **Follow section 11 exactly:**
   - never check out PR code in a job that holds the App token
   - never interpolate untrusted input into shell commands
9. **Match the config schema in section 4,** and validate it in CI.
10. **Respect the human-only label rule.** The bot never calls the add-labels or remove-labels APIs on issues or pull requests.
11. **Add tests for every acceptance scenario in section 16** that touches the phase you are building, first as unit tests, then as end-to-end tests in the sandbox.
12. **Writing style for every comment, doc and message:** plain and direct; no em dashes, no Oxford commas, no emojis; no claims that planned work is done.
13. **Report at the end of each phase:**
    - pull requests opened
    - scenarios passed, with links to the runs
    - anything that couldn't be done through the API, as manual steps
    - every deviation from this spec, and why