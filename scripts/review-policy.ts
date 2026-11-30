import assert from "node:assert/strict";

export type ReviewMode = "solo" | "independent";

export function checkReviewRuleset(value: unknown, mode: ReviewMode) {
  const independent = mode === "independent";
  assert.deepEqual(
    value,
    {
      name: "review",
      target: "branch",
      enforcement: "active",
      bypass_actors: [],
      conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
      rules: [
        {
          type: "pull_request",
          parameters: {
            required_approving_review_count: independent ? 1 : 0,
            dismiss_stale_reviews_on_push: independent,
            require_code_owner_review: independent,
            require_last_push_approval: independent,
            required_review_thread_resolution: true,
            allowed_merge_methods: ["squash"],
          },
        },
      ],
    },
    "Review ruleset differs from the " + mode + " approval policy",
  );
}
