/**
 * Load signing secrets from ~/secrets/disiplino/release-signing.env
 * and build a signed release APK pointed at disciplino.ir.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envFile = path.join(
  os.homedir(),
  "secrets",
  "disiplino",
  "release-signing.env",
);

if (!existsSync(envFile)) {
  console.error(`Missing ${envFile}`);
  console.error("Run: npm run create:keystore");
  process.exit(1);
}

const loaded = {};
for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#")) continue;
  const eq = trimmed.indexOf("=");
  if (eq <= 0) continue;
  loaded[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
}

const required = [
  "DISIPLINO_KEYSTORE_FILE",
  "DISIPLINO_KEYSTORE_PASSWORD",
  "DISIPLINO_KEY_ALIAS",
  "DISIPLINO_KEY_PASSWORD",
];
const missing = required.filter((name) => !loaded[name]?.trim());
if (missing.length > 0) {
  console.error(`Incomplete signing env: ${missing.join(", ")}`);
  process.exit(1);
}

const env = {
  ...process.env,
  ...loaded,
  NEXT_PUBLIC_API_BASE_URL:
    loaded.NEXT_PUBLIC_API_BASE_URL || "https://disciplino.ir/api/v1",
};

const result = spawnSync(
  process.execPath,
  [path.join(root, "scripts", "build-apk.mjs"), "release"],
  { cwd: root, stdio: "inherit", env },
);
process.exit(result.status ?? 1);
