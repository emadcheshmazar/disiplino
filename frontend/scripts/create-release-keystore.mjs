/**
 * Create a release keystore outside the Git repo.
 *
 * Usage:
 *   node ./scripts/create-release-keystore.mjs
 *
 * Writes:
 *   %USERPROFILE%/secrets/disiplino/disiplino-release.jks
 *   %USERPROFILE%/secrets/disiplino/release-signing.env
 */
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

const outDir = path.join(os.homedir(), "secrets", "disiplino");
const keystoreFile = path.join(outDir, "disiplino-release.jks");
const envFile = path.join(outDir, "release-signing.env");
const alias = "disiplino";
const javaHome = process.env.JAVA_HOME?.trim();
const keytool = javaHome
  ? path.join(
      javaHome,
      "bin",
      process.platform === "win32" ? "keytool.exe" : "keytool",
    )
  : "keytool";

if (existsSync(keystoreFile)) {
  console.error(`Keystore already exists: ${keystoreFile}`);
  console.error("Delete it only if you intentionally want a new signing key.");
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });
const storePassword = randomBytes(18).toString("base64url");
const keyPassword = storePassword;

const result = spawnSync(
  keytool,
  [
    "-genkeypair",
    "-v",
    "-keystore",
    keystoreFile,
    "-storetype",
    "JKS",
    "-keyalg",
    "RSA",
    "-keysize",
    "2048",
    "-validity",
    "10000",
    "-alias",
    alias,
    "-storepass",
    storePassword,
    "-keypass",
    keyPassword,
    "-dname",
    "CN=Disciplino, OU=Mobile, O=Disciplino, L=Tehran, ST=Tehran, C=IR",
  ],
  { encoding: "utf8" },
);

if (result.status !== 0) {
  console.error(result.stderr || result.stdout || "keytool failed");
  process.exit(result.status ?? 1);
}

const envContents = [
  `# Keep this file private. Never commit it.`,
  `DISIPLINO_KEYSTORE_FILE=${keystoreFile.replaceAll("\\", "/")}`,
  `DISIPLINO_KEYSTORE_PASSWORD=${storePassword}`,
  `DISIPLINO_KEY_ALIAS=${alias}`,
  `DISIPLINO_KEY_PASSWORD=${keyPassword}`,
  `NEXT_PUBLIC_API_BASE_URL=https://disciplino.ir/api/v1`,
  "",
].join("\n");

writeFileSync(envFile, envContents, { encoding: "utf8", mode: 0o600 });

console.log(`Keystore: ${keystoreFile}`);
console.log(`Signing env: ${envFile}`);
console.log("Back up both files somewhere safe (password manager / offline copy).");
console.log("Then build release with:");
console.log("  npm run build:apk:release:prod");
