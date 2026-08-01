/**
 * Turn Next.js' static export into a deterministic offline-capable PWA.
 *
 * The source service worker cannot know Turbopack's hashed filenames ahead of
 * time. After `next build`, this script discovers the runtime shell assets,
 * injects them into out/sw.js and versions the cache from their contents.
 */
import { createHash } from "node:crypto";
import {
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outputDirectory = path.join(root, "out");
const serviceWorkerPath = path.join(outputDirectory, "sw.js");

const CACHE_MARKER = "__DISIPLINO_BUILD__";
const PRECACHE_MARKER = "/*__DISIPLINO_PRECACHE__*/ []";

function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const absolutePath = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(absolutePath) : [absolutePath];
  });
}

function toPublicUrl(absolutePath) {
  return `/${path.relative(outputDirectory, absolutePath).split(path.sep).join("/")}`;
}

function isRuntimeShellAsset(publicUrl) {
  if (publicUrl === "/index.html" || publicUrl === "/manifest.webmanifest") {
    return true;
  }
  if (/^\/(?:favicon\.ico|icon-\d+\.png)$/.test(publicUrl)) {
    return true;
  }
  return (
    publicUrl.startsWith("/_next/static/") &&
    /\.(?:css|ico|js|png|svg|webp|woff2?)$/i.test(publicUrl)
  );
}

if (!statSync(outputDirectory).isDirectory()) {
  throw new Error("PWA preparation requires the Next.js out directory.");
}

const assetPaths = walk(outputDirectory)
  .filter((filePath) => isRuntimeShellAsset(toPublicUrl(filePath)))
  .sort((left, right) => left.localeCompare(right));
const publicUrls = assetPaths.map(toPublicUrl);

const buildHash = createHash("sha256");
for (const assetPath of assetPaths) {
  buildHash.update(toPublicUrl(assetPath));
  buildHash.update(readFileSync(assetPath));
}
const version = buildHash.digest("hex").slice(0, 12);

let serviceWorker = readFileSync(serviceWorkerPath, "utf8");
if (!serviceWorker.includes(CACHE_MARKER) || !serviceWorker.includes(PRECACHE_MARKER)) {
  throw new Error("Service-worker build markers are missing.");
}

serviceWorker = serviceWorker
  .replace(CACHE_MARKER, version)
  .replace(PRECACHE_MARKER, JSON.stringify(publicUrls, null, 2));
writeFileSync(serviceWorkerPath, serviceWorker);

console.log(
  `Prepared PWA cache ${version} with ${publicUrls.length} generated assets.`,
);
