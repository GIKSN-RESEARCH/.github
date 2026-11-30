import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";
import type { Config, Identity } from "./types.js";

export interface Credentials {
  workflowToken: string;
  appId: string;
  privateKey: string;
}
export interface AppToken {
  token: string;
  slug: string;
}
export interface AppPermissions {
  contents: "read";
  metadata: "read";
  pull_requests: "read" | "write";
  issues: "read" | "write";
  members?: "read";
}
export type MintAppToken = (
  appId: string,
  privateKey: string,
  owner: string,
  repo: string,
  permissions: AppPermissions,
) => Promise<AppToken>;

export const mintAppToken: MintAppToken = async (appId, privateKey, owner, repo, permissions) => {
  const auth = createAppAuth({ appId, privateKey });
  const jwt = await auth({ type: "app" });
  const app = new Octokit({ auth: jwt.token });
  const installation = await app.apps.getRepoInstallation({ owner, repo });
  const result = await auth({
    type: "installation",
    installationId: installation.data.id,
    repositoryNames: [repo],
    permissions: { ...permissions },
  });
  if (!installation.data.app_slug) throw new Error("App installation did not provide a slug");
  return { token: result.token, slug: installation.data.app_slug };
};

export async function resolveIdentity(
  config: Config,
  credentials: Credentials,
  owner: string,
  repo: string,
  mint: MintAppToken = mintAppToken,
  writeTarget: "issues" | "pull_requests" | "none" = "none",
): Promise<Identity> {
  if (!credentials.workflowToken) throw new Error("A workflow token is required");
  if (config.identity.mode === "actions-token" || !credentials.appId) {
    return {
      mode: "actions-token",
      botLogin: "github-actions[bot]",
      token: credentials.workflowToken,
      notices: ["Interim identity: repository workflow token"],
    };
  }
  if (!credentials.privateKey)
    throw new Error("App ID is configured but its private key is missing; no mutations allowed");
  const permissions: AppPermissions = {
    contents: "read",
    metadata: "read",
    pull_requests: writeTarget === "pull_requests" ? "write" : "read",
    issues: writeTarget === "issues" ? "write" : "read",
  };
  if (config.maintainers.source === "team") permissions.members = "read";
  const result = await mint(credentials.appId, credentials.privateKey, owner, repo, permissions);
  return {
    mode: "app",
    botLogin: result.slug + "[bot]",
    token: result.token,
    notices: ["App identity selected"],
  };
}
