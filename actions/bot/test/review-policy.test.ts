import { describe, expect, it } from "vitest";
import { checkReviewRuleset } from "../../../scripts/review-policy.js";
import active from "../../../config/rulesets/review.json" with { type: "json" };
import independent from "../../../config/ruleset-templates/review-second-maintainer.json" with { type: "json" };
import policy from "../../../config/review-mode.json" with { type: "json" };

describe("review activation", () => {
  it("validates the active rules against the selected mode", () => {
    const mode = policy.mode;
    if (mode !== "solo" && mode !== "independent") throw new Error("unknown review mode");
    expect(() => checkReviewRuleset(active, mode)).not.toThrow();
  });
  it("preserves independent approval for the second maintainer", () => {
    expect(() => checkReviewRuleset(independent, "independent")).not.toThrow();
    expect(() => checkReviewRuleset(independent, "solo")).toThrow();
  });
  it("refuses a bypass on the review gate", () => {
    expect(() =>
      checkReviewRuleset(
        {
          ...independent,
          bypass_actors: [{ actor_type: "OrganizationAdmin", bypass_mode: "pull_request" }],
        },
        "independent",
      ),
    ).toThrow();
  });
});
