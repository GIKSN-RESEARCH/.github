# Maintainers

How GIKSN Research projects are run: who can do what, what they owe contributors and how people move between roles.

Phase 1 provides contribution checks, PR guidance and label-definition sync. The [rollout runbook](docs/governance/phase-1-runbook.md) describes how to apply and verify these controls. Commands, dashboards, sweeps and automated releases are planned for later phases.

## Current maintainers

| Name | GitHub | Role | Areas | Since |
| --- | --- | --- | --- | --- |
| Siddharth Manjul | @SiddharthManjul | Lead maintainer | All | 2026 |

## Roles

| Role | Can | GitHub permission | How it is earned |
| --- | --- | --- | --- |
| Contributor | Open issues and pull requests, claim issues, review | None needed | Anyone |
| Triager | Label, assign, close and reopen issues and pull requests | Triage | Consistent, accurate triage help over at least a month, nominated by a maintainer |
| Reviewer | Approval counts as code owner approval for their areas | Write, listed in CODEOWNERS for those areas | At least 5 substantive merged contributions in the area and 10 useful reviews, nominated by a maintainer |
| Maintainer | Merge, manage releases, run RFPs, moderate | Maintain | At least 3 months as an active reviewer, nominated by a maintainer, no objection from other maintainers within 7 days |
| Lead maintainer | Final decision when consensus fails, owns governance changes | Admin | Founder. Changes through an RFP |

Nominations happen in a private maintainer discussion. The person is asked before anything is announced. Every promotion is announced in Discussions and recorded in this file.

## What maintainers owe contributors

| Duty | Target | How it is tracked |
| --- | --- | --- |
| Triage a new issue | 3 working days | Issues with `needs-triage` older than that are reviewed weekly |
| First response on a ready pull request | 3 working days | Manual review queue until Phase 3 |
| Re-review after the author pushes changes | 2 working days | Manual review queue until Phase 3 |
| Acknowledge a security report | 3 working days | Security advisory timeline |
| Close an RFP's final comment period | 7 days after it opens | RFP status line |
| Credit contributors | Every release | Maintainer-written release notes until Phase 4 |

Missing a target is not a failure on its own. Missing it silently is. If a maintainer can't meet a target, they say so on the issue or pull request.

## How to review

### Principles

- Correctness before speed. A fast wrong answer is worse than a slow right one.
- Review the change, not the person. Be specific and explain the why behind every required change.
- Approve when it is good enough to merge, not when it is perfect. Follow-ups can be new issues.

### Every pull request

- [ ] The linked issue is assigned to the author, or the pull request has `small-fix`
- [ ] The scope matches the issue and nothing unrelated is included
- [ ] The title reads well as a changelog line
- [ ] Every required check is green

### Code

- [ ] The behaviour is right, including edge cases and failure paths
- [ ] The tests would fail without the change
- [ ] Public items have docs
- [ ] Every `unsafe` block is necessary, as small as possible and has a convincing `// SAFETY:` comment
- [ ] New dependencies are justified, maintained and appropriately licensed
- [ ] Performance claims come with benchmark output and hardware
- [ ] GPU changes come with pasted GPU test output and hardware

### Research note

- [ ] It answers the question it set out to answer
- [ ] Every claim is sourced, with primary sources where possible
- [ ] The recommendation is clear and follows from the findings

### Experiment

- [ ] It can be rerun from the folder alone
- [ ] `env.txt` is complete
- [ ] The numbers in `README.md` match `results.json`
- [ ] The conclusion doesn't claim more than the data shows. Negative results are welcome

### Request for Proposal (RFP)

- [ ] The motivation is clear and the alternatives are real ones
- [ ] There is a verification plan
- [ ] Open questions are listed
- [ ] The final comment period was announced, and the decision and reason are recorded in the file before merging

### Writing review comments

- Prefix optional suggestions with `nit:`.
- Use "Request changes" only with an explicit list of what must change.
- Use "Approve" with comments when everything remaining is optional.
- Ask questions when you're unsure rather than asserting.

### After the review

- Re-review within 2 working days of the author's update.
- If the author is silent for 14 days after a review, close the pull request with a kind note that it can be reopened.
- Thank first-time contributors in the merge comment.

## Merging

The repository rulesets enforce these merge rules.

- Every change reaches `main` through a pull request. Nobody, including admins, can push to `main` directly, force-push it or delete it.
- Every required check must pass. Nobody can bypass checks.
- Squash merge only. The pull request title becomes the commit message.
- While there is one maintainer, every pull request can enter the squash merge queue with zero formal approvals. CODEOWNERS routes reviews. Resolve every review thread and wait for the required checks to pass. Neither the integrity rule nor the review rule has a bypass actor.

### When a second maintainer joins

1. Add the second maintainer to the maintainer list and CODEOWNERS. Verify they can approve changes for the relevant paths.
2. In the same governance PR, copy `config/ruleset-templates/review-second-maintainer.json` to `config/rulesets/review.json` and set `config/review-mode.json` to `{"mode":"independent"}`. The template requires one code owner approval, dismisses stale reviews and requires approval of the latest push by another reviewer. Run `npm run check:config`.
3. After the PR merges, update the existing repository-level `review` ruleset by ID, starting with the sandbox. Read it back and check that a fresh PR waits for the second maintainer's approval. Then repeat for each managed production repository. Keep the integrity ruleset active throughout.

## Triage

1. New issues arrive with `needs-triage`.
2. A triager or maintainer reads it. They reproduce bugs, ask for missing details and add one `area/` label.
3. They decide one of:
   - **Claimable:** add `help wanted`, or `good first issue` if it meets the bar below. Remove `needs-triage`.
   - **Maintainer work:** remove `needs-triage` and assign it.
   - **Needs a design first:** add `needs-rfp`.
   - **Won't do:** close it with a one-line reason.
4. `blocked` is added with a link to the blocking issue, and removed when that lands.

**Labels are applied by people only.** Automation never adds or removes labels, apart from the default labels set by issue forms.

### The bar for `good first issue`

A good first issue:

- names the files to change and the test that proves it's done
- needs no design decisions
- is likely under about 200 changed lines
- has a maintainer ready to answer questions on it

If it fails any of these, it is `help wanted` instead.

## Decisions

- **Day-to-day:** lazy consensus. A maintainer proposes, and silence for 3 working days means agreement.
- **Public APIs, file formats and architecture:** the RFP process in CONTRIBUTING.md.
- **Disagreement:** argued in the open on the issue or RFP. If maintainers can't agree, the lead maintainer decides and writes down why.
- **Governance changes:** an RFP in the `.github` repository.

## Code of Conduct enforcement

Reports go to manjulsiddharth09@gmail.com and are seen only by maintainers who are not involved. The reporter's identity is kept confidential.

Maintainers follow the Contributor Covenant enforcement ladder:

| Step | When | Action |
| --- | --- | --- |
| 1. Correction | Inappropriate language or unwelcome behaviour | Private written note explaining the problem. A public apology may be requested |
| 2. Warning | A single serious incident or repeated minor ones | Written warning with consequences for continuing. No interaction with the people involved for a set period |
| 3. Temporary ban | Serious or sustained violation | Blocked from the org for a set period using GitHub's org block, plus interaction limits on affected repositories |
| 4. Permanent ban | A pattern of violations, harassment or aggression | Permanent org block |

Moderators can also hide comments, lock heated threads and set temporary interaction limits while a report is handled. Every enforcement action is logged privately with the date, the step and the reason. Maintainers involved in a report step aside from deciding it.

## Security response

Reports come in through GitHub private vulnerability reporting or manjulsiddharth09@gmail.com.

| Stage | Target |
| --- | --- |
| Acknowledge the reporter | 3 working days |
| Confirm and assess severity | 7 days |
| Fix released and advisory published | 90 days, sooner for critical issues |

Fixes are developed in a private security advisory fork. Advisories are published through GitHub Security Advisories, with a CVE requested where it applies. Reporters are credited unless they ask not to be.

## Releases

Projects are pre-1.0 and may break APIs between minor versions. A release is a maintainer-merged pull request that bumps versions and updates the changelog. The Phase 1 release-tag ruleset allows only org admins to create, update or delete `v*` tags. Workflow-token release authority remains a Phase 4 sandbox gate. Every changelog credits the contributors in it.

## Account security

- The maintainer must require two-factor authentication for every org member and verify it during rollout.
- Maintainers sign in with a security key or authenticator app, not SMS.
- Secrets live only in GitHub encrypted secrets, never in a repository.
- Workflow tokens default to read-only. Workflows from first-time contributors need a maintainer's approval before they run.

## Operating the foundation

Read the [Phase 1 runbook](docs/governance/phase-1-runbook.md) before enabling mutations or protection. `GIKSN_BOT_DISABLED=true` blocks writes. The shared defaults preview mutations. Each deployed repository opts in to PR guidance and label sync. Manual label runs preview by default. Select **Apply** to change definitions. No GitHub App or maintainer team is needed in interim mode. The App and team paths stay switched off.

For RFP acceptance, follow the decision-record contract in that runbook. Until Phase 2, commands are recorded manually and do not execute automation.

## Stepping down

- A maintainer inactive for 6 months moves to emeritus. Their write access is removed and they stay credited below. They can return by asking.
- A maintainer can step down at any time by opening a pull request to this file.
- A maintainer who seriously breaches the Code of Conduct or abuses their access is removed by the lead maintainer, with the reason recorded privately.

## Conflicts of interest

Maintainers disclose any employer or financial interest in a change they review. Once there are two or more maintainers, a maintainer does not approve a change that mainly benefits their employer without a second maintainer's approval.

## Emeritus

None yet.
