import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const manifest = JSON.parse(readFileSync("dist/manifest.json"));
const pkg = JSON.parse(readFileSync("package.json"));
if (pkg.version !== manifest.version || pkg.name !== manifest.name) throw Error("Manifest/package mismatch");
const out = resolve("web-ext-artifacts");
mkdirSync(out, { recursive: true });
mkdirSync("target", { recursive: true });
const stage = mkdtempSync("target/amo-");
const base = pkg.name + "-" + pkg.version;
function archive(folder, suffix, files) {
  const zip = resolve(out, base + suffix + ".zip");
  if (process.platform === "win32") {
    execFileSync("tar.exe", ["-a", "-cf", zip, ...files], { cwd: folder });
  } else {
    const temp = resolve(stage, base + suffix + ".zip");
    execFileSync("zip", ["-q", "-X", temp, ...files], { cwd: folder });
    copyFileSync(temp, zip);
  }
  console.log(zip);
}

function sources(dir, pattern) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && pattern.test(entry.name))
    .map(entry => (entry.parentPath + "/" + entry.name).replaceAll("\\", "/")).sort();
}
const extension = sources("extension", /\.(ts|html|css|svg|json)$/);
const filters = ["NOTICE.txt", "th-license.txt", "versions.json", "cosmetic.json", "network.json"];
const files = [...extension.map(file => file.slice(10).replace(/\.ts$/, ".js")), ...filters.map(f => "filters/" + f)];
// Only the development manifest automatically runs the local fixture script.
manifest.content_scripts = manifest.content_scripts.filter(script => script.matches.includes("https://www.youtube.com/*"));
if (manifest.content_scripts.length !== 1) throw Error("Unexpected YouTube registration");
for (const file of files) {
  mkdirSync(resolve(stage, file, ".."), { recursive: true });
  if (file === "manifest.json") writeFileSync(stage + "/" + file, JSON.stringify(manifest, null, 2) + "\n");
  else copyFileSync("dist/" + file, stage + "/" + file);
}
archive(stage, "", files);
archive(".", "-source", [
  "README.md", "BUILD.md", "PRIVACY.md", "RELEASE_NOTES.md", "package.json", "package-lock.json", "tsconfig.json",
  ...extension, ...sources("scripts", /\.mjs$/), ...sources("tests", /\.(mjs|html)$/),
  "filters/easylist.txt", "filters/thai.txt", "filters/NOTICE.txt", "filters/th-license.txt",
]);
