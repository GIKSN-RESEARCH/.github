import type { Config, GitHub, Identity } from "./types.js";

export class MaintainerResolver {
  readonly notices: string[] = [];
  constructor(
    readonly github: GitHub,
    readonly config: Config,
    readonly mode: Identity["mode"],
  ) {}
  async isMaintainer(login: string): Promise<boolean> {
    if (this.config.maintainers.source === "team") {
      if (this.mode === "app") return this.github.teamMember(this.config.maintainers.team, login);
      this.notices.push("Team source requires the App; using configured maintainer logins");
    }
    if (this.config.maintainers.logins.some((l) => l.toLowerCase() === login.toLowerCase()))
      return true;
    if (!this.config.maintainers.include_repo_admins) return false;
    const permission = await this.github.permission(login);
    return permission === "admin" || permission === "maintain";
  }
}
