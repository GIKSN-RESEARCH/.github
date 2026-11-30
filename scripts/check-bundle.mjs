import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

function hashes(directory, prefix = "") {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const name = prefix + entry.name;
      if (entry.isDirectory()) return hashes(join(directory, entry.name), name + "/");
      return [
        [
          name,
          createHash("sha256")
            .update(readFileSync(join(directory, entry.name)))
            .digest("hex"),
        ],
      ];
    })
    .sort(([a], [b]) => a.localeCompare(b));
}
const temporary = mkdtempSync(join(tmpdir(), "giksn-bundle-"));
try {
  execFileSync(resolve("node_modules/.bin/tsc"), ["-p", "tsconfig.build.json"], {
    stdio: "inherit",
  });
  execFileSync(
    process.execPath,
    [
      resolve("node_modules/@vercel/ncc/dist/ncc/cli.js"),
      "build",
      ".giksn-build/actions/bot/src/main.js",
      "-o",
      join(temporary, "dist"),
      "--minify",
      "--license",
      "licenses.txt",
    ],
    { stdio: "inherit" },
  );
  if (
    JSON.stringify(hashes("actions/bot/dist")) !== JSON.stringify(hashes(join(temporary, "dist")))
  ) {
    throw new Error(
      "Committed action bundle is stale. Run npm run build and commit actions/bot/dist.",
    );
  }
  console.log("Committed action bundle matches a clean build.");
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
