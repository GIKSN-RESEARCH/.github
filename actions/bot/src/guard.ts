import type { Config } from "./types.js";

export type MutationStatus = "applied" | "dry-run" | "disabled" | "cap";
export class MutationGuard {
  attempted = 0;
  applied = 0;
  readonly log: string[] = [];
  constructor(
    readonly config: Config,
    readonly repoDisabled: boolean,
    readonly forceDryRun = false,
  ) {}
  async run(description: string, operation: () => Promise<unknown>): Promise<MutationStatus> {
    if (!this.config.enabled || this.repoDisabled) {
      this.log.push("disabled: " + description);
      return "disabled";
    }
    if (this.attempted >= this.config.policy.max_mutations_per_run) {
      this.log.push("mutation cap reached: " + description);
      return "cap";
    }
    this.attempted++;
    if (this.config.dry_run || this.forceDryRun) {
      this.log.push("dry-run: " + description);
      return "dry-run";
    }
    await operation();
    this.applied++;
    this.log.push("applied: " + description);
    return "applied";
  }
}
