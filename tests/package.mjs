import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const { version } = JSON.parse(readFileSync("package.json"));
if (
  process.env.GITHUB_REF_TYPE === "tag" &&
  process.env.GITHUB_REF_NAME !== "v" + version
)
  throw Error("Version mismatch");
const file = "document-forge-" + version + ".tar.gz";
mkdirSync("dist", { recursive: true });
execFileSync("tar", [
  "--sort=name",
  "--mtime=@0",
  "--owner=0",
  "--group=0",
  "--numeric-owner",
  "--mode=u+rwX,go+rX,go-w",
  "-czf",
  "dist/" + file,
  "site",
  "forms",
  "README.md",
  "LICENSE",
  "THIRD-PARTY.md",
  "CHANGELOG.md",
]);
writeFileSync(
  "dist/SHA256SUMS",
  createHash("sha256")
    .update(readFileSync("dist/" + file))
    .digest("hex") +
    "  " +
    file +
    "\n",
);
