import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { compileLists, compileCosmetic } from "../dist/compiler.js";
export { compileLists };

export function buildFilters() {
  const lines = name => readFileSync("filters/" + name + ".txt", "utf8").split(/\r?\n/);
  const easy = lines("easylist"), thai = lines("thai");
  const result = compileLists(easy, thai);
  if (!result.domains || !result.paths || result.conditions.length > 5000) throw Error("Invalid filter snapshot or DNR quota exceeded");
  mkdirSync("dist/filters", { recursive: true });
  writeFileSync("dist/filters/cosmetic.json", JSON.stringify(compileCosmetic(easy, thai)));
  const versions = [easy, thai].map(lines => lines.find(line => line.startsWith("! Version: ")).slice(11));
  writeFileSync("dist/filters/versions.json", JSON.stringify(versions));
  writeFileSync("dist/filters/network.json", JSON.stringify({ easy: result.conditions.slice(0, result.easyCount), thai: result.conditions.slice(result.easyCount) }));
  for (const file of ["NOTICE.txt", "th-license.txt"]) copyFileSync("filters/" + file, "dist/filters/" + file);
  console.log("EasyList domains:", result.domains, "Thai domains:", result.thaiHosts, "Thai paths:", result.paths, "DNR rules:", result.conditions.length);
}
