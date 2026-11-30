# Phase 1 maintainer rollout

Use this procedure to deploy the reviewed configuration and verify its effect. The [phase report](phase-1-report.md) records live evidence for each gate.

## Order

1. Review the accepted decisions, central action source, committed bundle and PR checks. Merge the central foundation PR after its read-only checks pass. The first central PR introduces workflows that do not exist on its base. Its new `pull_request_target` metadata checks cannot run until that workflow is merged. The same initial-base limitation applies to new metadata callers in the other repositories. Record this bootstrap limitation. Do not claim a missing check passed.
2. Re-pin the managed caller PRs to the final reviewed central commit after merge. A squash merge produces a different SHA from the source branch. The branch commit is sufficient for pre-merge read-only CI but the rollout must use the merged commit. Re-run checks after any pin change.
3. Merge the sandbox foundation PR. It contains synthetic fixtures only. Leave the two production caller PRs open until sandbox validation passes.
4. Back up live settings, classic branch protection, rulesets, labels and Actions settings. Confirm that every desired check exists and comes from GitHub Actions. Use the observed check-run names, including any reusable-workflow prefix, in canonical rulesets. Confirm a check belongs to integration ID 15368 by reading the check run's `app.id`.
5. Apply the sandbox settings and rulesets as the maintainer. Read them back and compare with `config/`. Preserve classic protection until the replacement has been verified. Do not remove protection to make a failed check pass. Never use an integrity bypass.
6. Prove merge queue admission, `merge_group` delivery, direct-push refusal and successful queue completion in solo-maintainer mode in the sandbox. If queue rules are rejected by the plan or API, stop and record the blocker. Do not replace the queue with an undocumented merge path.
7. Run the sandbox label workflow in preview mode and compare the label snapshots. Enable writes in the sandbox repository override and its callers through a PR. The shared default stays in dry run. The sandbox manual label workflow previews by default. Select `apply=true` to sync definitions. Verify the human-applied label on a disposable issue survives the sync.
8. After sandbox gates pass, merge each production caller PR. Include the writer opt-in in a reviewed PR. Apply settings and rulesets as the maintainer, read them back then repeat applicable scenarios. A destructive label test or rejected push belongs only in the sandbox.
9. Remove the central bootstrap exemption in a follow-up PR once rollout is complete. Its expiry is not extended automatically. Record live evidence in the phase report.

Settings and rulesets are maintainer actions under system section 19.5. This runbook does not authorize a tool to apply them automatically.

## Read-only backup commands

Run in a fresh scratch directory. Repeat only for `.github`, `inference`, `ThinkGraph` and `bot-sandbox`.

```bash
repo='GIKSN-RESEARCH/bot-sandbox'
gh api "repos/$repo" > repository-before.json
gh api "repos/$repo/branches/main/protection" > protection-before.json
gh api "repos/$repo/rulesets?includes_parents=true" > rulesets-before.json
gh api --paginate "repos/$repo/labels?per_page=100" > labels-before.json
gh api "repos/$repo/actions/permissions/workflow" > actions-before.json
```

An empty new sandbox can return 404 for classic protection. Confirm that response before recording it as absent. A 403 is not an empty configuration.

## Settings checklist

The desired state is in `config/repos.yml`. Apply only the reviewed values through the repository Settings UI or exact scoped API calls. Verify squash only, PR title and body as the squash message, branch deletion on merge, no auto-merge, web sign-off, wiki off, Discussions enabled, security reporting and secret scanning. Verify Dependabot alerts and security updates separately. Verify Actions defaults are read-only, cannot approve PRs and require approval for first-time contributors. Org 2FA and base permissions are separate maintainer checks. Do not claim a setting succeeded from a saved JSON file alone.

## Ruleset application

From the reviewed central checkout, create the sandbox Rust integrity ruleset, review ruleset and tag ruleset. These commands change live controls and are for the maintainer to run after the earlier gates.

```bash
repo='GIKSN-RESEARCH/bot-sandbox'
gh api --method POST "repos/$repo/rulesets" --input config/rulesets/integrity-rust.json
gh api --method POST "repos/$repo/rulesets" --input config/rulesets/review.json
gh api --method POST "repos/$repo/rulesets" --input config/rulesets/release-tags.json
gh api "repos/$repo/rulesets?includes_parents=true"
```

Use `integrity-automation.json` for `.github`. Before updating an existing ruleset, inspect its ID and owner then use its scoped update endpoint. Do not create duplicate rulesets. `integrity` has no bypass actors. `review` requires zero approvals in solo-maintainer mode, including contributor PRs. CODEOWNERS requests review and GitHub still enforces repository merge permissions. When a second eligible reviewer joins, restore one code-owner approval after the last push, stale dismissal and no review bypass on all four repositories. Verify that a second person approves a queued PR. `release-tags` currently grants org admins only. The GitHub Actions tag bypass remains unproven and is a Phase 4 gate. No App, team or broader token is a Phase 1 prerequisite.

## Sandbox scenarios

Record the PR, run URL, event, head SHA, expected result and actual result for every row. Unit fixtures are not substitutes for these live checks. The approved single-account test uses a sandbox with no maintainer linked-issue exemption. Open a real PR, verify the missing-issue failure and link an issue assigned to the author. Keep the commit unchanged and verify the same bot comment resolves. Independent fork-author verification follows when another account participates.

| Scenario | Procedure and evidence |
| --- | --- |
| S4 | Sandbox fixture PR with a populated testing section and no linked issue. Expect `policy` failure and, after writers are enabled, one owned guidance comment. Assign a real issue to that account and link it. Re-run metadata by editing the PR body. Expect policy success and the same comment resolved |
| S5 | Sandbox fixture PR containing an unsigned commit. Expect read-only `dco` failure and guidance from the target workflow. Publish corrected signed-off history on a new branch, without force pushing shared history. Expect DCO success |
| S6 | Sandbox fixture PR changes `crates/kernels/` without `## GPU results`. Expect `policy` failure. Add honest hardware and execution evidence or have a maintainer perform the GPU validation. Hosted CI never runs GPU code |
| S7 | In the sandbox only, try a signed-off disposable commit directly to `main` with the org admin identity. Expect a ruleset rejection. Retain the rejection, base SHA and ruleset read-back. If it succeeds, stop rollout and repair protection |
| S13 | PR adds a numbered RFP marked Accepted with no Decision line. Expect `research` failure. A Draft with required sections should pass. A final decision must also match the trusted record and elapsed FCP |
| S14 | Apply a harmless synthetic label to a sandbox issue, note its assignment then remove a different unused canonical label definition manually. Run sync. Expect one owned drift issue and restoration. Re-run to resolve that same issue. Verify the issue's applied labels were unchanged |
| S21 | No App variable or secret exists and config forces `actions-token`. Run all Phase 1 checks and writers. Expect interim identity with no App authentication error. App/team adapters are covered by unit tests only |
| S16/S19 | With the kill switch set, verify no write occurs. Restore it then re-run the same event. Verify one comment and no duplicate drift issue. These additional Phase 1 guard checks do not complete all Phase 2 scenarios |
| F03 | Open a fork PR with a workflow-only change. Verify the read-only run's approval state and that target metadata checks execute only trusted central code. Read `GITHUB_TOKEN` event suppression behavior from observed runs. No PR-controlled code receives an App credential |

Required `title` and `policy` queue jobs report success without invoking a writer. DCO validates contributor commits. Research and unsafe scope validate the queued changes with read-only credentials. Verify all configured check contexts on the actual merge-group SHA.

## RFP decision records until commands ship

Phase 1 validates RFP decisions but does not implement command handlers. A maintainer may post `/fcp` as a human process record and announce the seven-day comment period manually. After seven calendar days, record a normal maintainer comment containing this hidden marker and an explanation. Replace all fixture values, including the real FCP comment ID and the design digest.

```text
<!-- giksn:rfp-decision {"status":"Accepted","reason":"Reason matching the RFP Decision line","design_sha256":"SHA256_OF_DESIGN","fcp_ends_at":"2026-12-08T12:00:00Z","fcp_comment_id":123} -->
```

Compute the digest from the exact RFP text with the exported `designDigest` function in `actions/bot/src/research.ts`. Status and Decision metadata lines are excluded. The validator checks the comment's live maintainer authority, the referenced maintainer `/fcp` comment, at least seven days since its last edit, decision comment timing and content digest. Later command automation must write this same contract and link the human decision command. Changes to a design after acceptance invalidate the record.

## Recovery

Set `GIKSN_BOT_DISABLED=true` in the affected repository to block writes. Keep read-only required checks active. Review the job summary. Revert a faulty change on a new signed-off branch and open a PR. Never force-push `main`, disable integrity checks or widen an App permission to unblock rollout. A failed label sync can resume on the next run because it reads current definitions and only changes differences.

The initial sandbox README is the sole root initialization push before any protection exists. All foundation code changes use PRs. Do not add sensitive test data to this public repository.
