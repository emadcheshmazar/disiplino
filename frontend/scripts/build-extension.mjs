/**
 * Package the lightweight Chrome Manifest V3 popup extension.
 *
 * The extension talks to the same FastAPI backend as web/APK using a
 * per-device profile token from /auth/login. It does not embed the Next.js UI.
 */
import { ZipArchive } from "archiver";
import {
  cpSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repositoryRoot = path.dirname(root);
const sourceDirectory = path.join(root, "extension");
const outputRoot = path.join(repositoryRoot, "dist");
const extensionDirectory = path.join(outputRoot, "chrome-extension");
const zipPath = path.join(outputRoot, "disiplino-chrome-extension.zip");

const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";
const appUrl = (
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.DISIPLINO_APP_URL ??
  "https://app.disciplino.ir"
).replace(/\/$/, "");

if (!/^https?:\/\//i.test(apiBase)) {
  console.error(
    [
      "build:extension requires NEXT_PUBLIC_API_BASE_URL to be an absolute URL.",
      "",
      "Example (production):",
      '  $env:NEXT_PUBLIC_API_BASE_URL = "https://disciplino.ir/api/v1"',
      '  $env:NEXT_PUBLIC_APP_URL = "https://app.disciplino.ir"',
      "  npm run build:extension",
      "",
      "Example (local API):",
      '  $env:NEXT_PUBLIC_API_BASE_URL = "http://localhost:8000/api/v1"',
      "  npm run build:extension",
    ].join("\n"),
  );
  process.exit(1);
}

if (!/^https?:\/\//i.test(appUrl)) {
  console.error("NEXT_PUBLIC_APP_URL / DISIPLINO_APP_URL must be an absolute URL.");
  process.exit(1);
}

const apiOrigin = new URL(apiBase).origin;
const packageJson = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

rmSync(extensionDirectory, { recursive: true, force: true });
mkdirSync(extensionDirectory, { recursive: true });

const filesToCopy = [
  "popup.html",
  "popup.css",
  "popup.js",
  "api.js",
  "storage.js",
  "background.js",
];
for (const filename of filesToCopy) {
  cpSync(path.join(sourceDirectory, filename), path.join(extensionDirectory, filename));
}

const configTemplate = readFileSync(
  path.join(sourceDirectory, "config.template.js"),
  "utf8",
);
writeFileSync(
  path.join(extensionDirectory, "config.js"),
  configTemplate
    .replaceAll("__API_BASE_URL__", apiBase)
    .replaceAll("__APP_URL__", appUrl),
);

for (const icon of ["icon-192.png", "icon-512.png"]) {
  const from = path.join(root, "public", icon);
  if (!existsSync(from)) {
    throw new Error(`Missing icon: ${from}`);
  }
  cpSync(from, path.join(extensionDirectory, icon));
}

const manifest = {
  manifest_version: 3,
  name: "دیسیپلینو",
  short_name: "دیسیپلینو",
  version: packageJson.version,
  description: "امروز را ببین، تسک بساز، و با وب/اپ همگام بمان",
  icons: {
    16: "icon-192.png",
    32: "icon-192.png",
    48: "icon-192.png",
    128: "icon-512.png",
  },
  action: {
    default_title: "دیسیپلینو",
    default_popup: "popup.html",
    default_icon: {
      16: "icon-192.png",
      32: "icon-192.png",
      48: "icon-192.png",
    },
  },
  background: {
    service_worker: "background.js",
    type: "module",
  },
  permissions: ["storage"],
  host_permissions: [`${apiOrigin}/*`],
  content_security_policy: {
    extension_pages: [
      "script-src 'self'",
      "object-src 'self'",
      `connect-src 'self' ${apiOrigin}`,
      "img-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
    ].join("; "),
  },
};

writeFileSync(
  path.join(extensionDirectory, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

mkdirSync(outputRoot, { recursive: true });
if (existsSync(zipPath)) {
  unlinkSync(zipPath);
}

await new Promise((resolve, reject) => {
  const output = createWriteStream(zipPath);
  const archive = new ZipArchive({ zlib: { level: 9 } });
  output.on("close", resolve);
  output.on("error", reject);
  archive.on("error", reject);
  archive.pipe(output);
  archive.directory(extensionDirectory, false);
  void archive.finalize();
});

console.log(`Chrome extension (unpacked): ${extensionDirectory}`);
console.log(`Chrome Web Store ZIP: ${zipPath}`);
console.log(`API: ${apiBase}`);
console.log(`App URL: ${appUrl}`);
