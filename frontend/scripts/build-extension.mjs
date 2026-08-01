/**
 * Package the shared static frontend as a Chrome Manifest V3 extension.
 *
 * Next.js emits inline React Flight bootstrap scripts. Manifest V3 correctly
 * rejects inline JavaScript, so this build externalizes those scripts without
 * weakening the extension CSP.
 */
import { ZipArchive } from "archiver";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const repositoryRoot = path.dirname(root);
const outputRoot = path.join(repositoryRoot, "dist");
const extensionDirectory = path.join(outputRoot, "chrome-extension");
const zipPath = path.join(outputRoot, "disiplino-chrome-extension.zip");
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";

if (!/^https?:\/\//i.test(apiBase)) {
  console.error(
    [
      "build:extension requires NEXT_PUBLIC_API_BASE_URL to be an absolute URL.",
      "",
      "Example:",
      "  $env:NEXT_PUBLIC_API_BASE_URL = \"https://api.example.com/api/v1\"",
      "  npm run build:extension",
    ].join("\n"),
  );
  process.exit(1);
}

const apiOrigin = new URL(apiBase).origin;
const build = spawnSync("npm", ["run", "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_API_BASE_URL: apiBase },
  shell: true,
});
if (build.status !== 0) {
  process.exit(build.status ?? 1);
}

rmSync(extensionDirectory, { recursive: true, force: true });
mkdirSync(extensionDirectory, { recursive: true });
cpSync(path.join(root, "out"), extensionDirectory, { recursive: true });
cpSync(
  path.join(root, "extension", "background.js"),
  path.join(extensionDirectory, "background.js"),
);

function removeBuildOnlyFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolutePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      removeBuildOnlyFiles(absolutePath);
      continue;
    }
    if (
      entry.name.endsWith(".txt") ||
      entry.name === "sw.js" ||
      entry.name === "manifest.webmanifest"
    ) {
      unlinkSync(absolutePath);
    }
  }
}

removeBuildOnlyFiles(extensionDirectory);
for (const optionalPath of ["404", "_not-found", "404.html"]) {
  rmSync(path.join(extensionDirectory, optionalPath), {
    recursive: true,
    force: true,
  });
}

const htmlPath = path.join(extensionDirectory, "index.html");
let html = readFileSync(htmlPath, "utf8")
  .replace(/<link rel="manifest"[^>]*>/g, "")
  .replace(/<meta name="mobile-web-app-capable"[^>]*>/g, "")
  .replace(/<meta name="apple-mobile-web-app-[^"]+"[^>]*>/g, "");
let inlineScriptIndex = 0;
html = html.replace(
  /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi,
  (_match, source) => {
    const filename = `extension-inline-${inlineScriptIndex}.js`;
    inlineScriptIndex += 1;
    writeFileSync(path.join(extensionDirectory, filename), `${source}\n`);
    return `<script src="/${filename}"></script>`;
  },
);
writeFileSync(htmlPath, html);

const packageJson = JSON.parse(
  readFileSync(path.join(root, "package.json"), "utf8"),
);
const manifest = {
  manifest_version: 3,
  name: "دیسیپلینو",
  short_name: "دیسیپلینو",
  version: packageJson.version,
  description: "مدیریت امروز، تسک‌ها، عادت‌ها و هدف‌ها",
  icons: {
    16: "icon-192.png",
    32: "icon-192.png",
    48: "icon-192.png",
    128: "icon-192.png",
  },
  action: {
    default_title: "باز کردن دیسیپلینو",
    default_icon: {
      16: "icon-192.png",
      32: "icon-192.png",
    },
  },
  background: {
    service_worker: "background.js",
  },
  host_permissions: [`${apiOrigin}/*`],
  content_security_policy: {
    extension_pages: [
      "script-src 'self'",
      "object-src 'self'",
      `connect-src 'self' ${apiOrigin}`,
      `img-src 'self' data: blob: ${apiOrigin}`,
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self' data:",
      "worker-src 'self'",
    ].join("; "),
  },
};
writeFileSync(
  path.join(extensionDirectory, "manifest.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

if (inlineScriptIndex === 0) {
  throw new Error("No Next.js inline scripts were found to externalize.");
}
if (/<script(?![^>]*\bsrc=)/i.test(html)) {
  throw new Error("The extension still contains inline scripts.");
}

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

console.log(`Chrome extension: ${extensionDirectory}`);
console.log(`Chrome Web Store ZIP: ${zipPath}`);
