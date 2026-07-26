/**
 * Build the static export for Capacitor with a public API base URL.
 *
 * Usage:
 *   NEXT_PUBLIC_API_BASE_URL=https://api.example.com/api/v1 npm run build:mobile
 *
 * Without an absolute http(s) URL the APK would bake in localhost and never
 * reach a deployed backend from a device.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const apiBase =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";

if (!/^https?:\/\//i.test(apiBase)) {
  console.error(
    [
      "build:mobile requires NEXT_PUBLIC_API_BASE_URL to be an absolute URL",
      "reachable from the phone (not localhost).",
      "",
      "Example:",
      "  set NEXT_PUBLIC_API_BASE_URL=https://api.example.com/api/v1",
      "  npm run build:mobile",
    ].join("\n"),
  );
  process.exit(1);
}

console.log(`Building mobile bundle with API ${apiBase}`);
const build = spawnSync("npm", ["run", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_API_BASE_URL: apiBase },
  shell: true,
});
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

if (!existsSync(path.join(root, "out", "index.html"))) {
  console.error("Static export missing out/index.html after build.");
  process.exit(1);
}

const sync = spawnSync("npx", ["cap", "sync", "android"], {
  cwd: root,
  stdio: "inherit",
  shell: true,
});
process.exit(sync.status ?? 1);
