/**
 * Build an installable APK from the shared static frontend.
 *
 * Debug builds need no signing configuration. Release builds read signing
 * secrets from environment variables so credentials never enter Git.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mode = process.argv[2];
const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "";
const javaExecutable = process.env.JAVA_HOME
  ? path.join(process.env.JAVA_HOME, "bin", process.platform === "win32" ? "java.exe" : "java")
  : "java";

if (mode !== "debug" && mode !== "release") {
  console.error("Usage: node ./scripts/build-apk.mjs <debug|release>");
  process.exit(1);
}
if (!/^https?:\/\//i.test(apiBase)) {
  console.error(
    "Set NEXT_PUBLIC_API_BASE_URL to an absolute API URL before building the APK.",
  );
  process.exit(1);
}

const javaVersionResult = spawnSync(javaExecutable, ["-version"], {
  encoding: "utf8",
});
const javaVersionOutput = `${javaVersionResult.stdout ?? ""}\n${javaVersionResult.stderr ?? ""}`;
const javaVersionMatch = javaVersionOutput.match(/version "(?:(1)\.)?(\d+)/);
const javaMajorVersion = javaVersionMatch
  ? Number(javaVersionMatch[1] ? javaVersionMatch[2] : javaVersionMatch[2])
  : 0;
if (javaVersionResult.status !== 0 || javaMajorVersion !== 21) {
  console.error(
    [
      "Android builds for this project require JDK 21.",
      `Detected: ${javaVersionOutput.trim() || "Java was not found."}`,
      "Set JAVA_HOME to the JDK directory, then retry.",
    ].join("\n"),
  );
  process.exit(1);
}

const androidSdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  (process.platform === "win32" && process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "Android", "Sdk")
    : "");
const variablesGradle = path.join(root, "android", "variables.gradle");
const variablesText = existsSync(variablesGradle)
  ? readFileSync(variablesGradle, "utf8")
  : "";
const compileSdkMatch = variablesText.match(
  /compileSdkVersion\s*=\s*(\d+)/,
);
const compileSdk = compileSdkMatch ? compileSdkMatch[1] : "36";
const platformDir = androidSdk
  ? path.join(androidSdk, "platforms", `android-${compileSdk}`)
  : "";
if (!androidSdk || !existsSync(platformDir)) {
  console.error(
    [
      `Android SDK Platform ${compileSdk} was not found.`,
      "Install it from Android Studio's SDK Manager and set ANDROID_HOME.",
      `Expected: ${platformDir || "(ANDROID_HOME unset)"}`,
    ].join("\n"),
  );
  process.exit(1);
}

if (mode === "release") {
  const requiredSecrets = [
    "DISIPLINO_KEYSTORE_FILE",
    "DISIPLINO_KEYSTORE_PASSWORD",
    "DISIPLINO_KEY_ALIAS",
    "DISIPLINO_KEY_PASSWORD",
  ];
  const missingSecrets = requiredSecrets.filter(
    (name) => !process.env[name]?.trim(),
  );
  if (missingSecrets.length > 0) {
    console.error(
      `Release signing variables are missing: ${missingSecrets.join(", ")}`,
    );
    process.exit(1);
  }
}

const mobileBuild = spawnSync("npm", ["run", "build:mobile"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_API_BASE_URL: apiBase },
  shell: true,
});
if (mobileBuild.status !== 0) {
  process.exit(mobileBuild.status ?? 1);
}

const gradleWrapper = path.join(
  root,
  "android",
  process.platform === "win32" ? "gradlew.bat" : "gradlew",
);
const task = mode === "release" ? "assembleRelease" : "assembleDebug";
const gradle = spawnSync(gradleWrapper, [task], {
  cwd: path.join(root, "android"),
  stdio: "inherit",
  env: process.env,
  shell: process.platform === "win32",
});
if (gradle.status !== 0) {
  process.exit(gradle.status ?? 1);
}

const apkPath = path.join(
  root,
  "android",
  "app",
  "build",
  "outputs",
  "apk",
  mode,
  `app-${mode}.apk`,
);
if (!existsSync(apkPath)) {
  console.error(`Gradle completed but the expected APK is missing: ${apkPath}`);
  process.exit(1);
}
console.log(`APK ready: ${apkPath}`);
