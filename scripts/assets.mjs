import { buildFilters } from "./filters.mjs";
import { copyFileSync } from "node:fs";

for (const file of ["manifest.json", "popup.html", "popup.css", "settings.html", "icon.svg", "off.svg"]) {
  copyFileSync("extension/" + file, "dist/" + file);
}
buildFilters();
