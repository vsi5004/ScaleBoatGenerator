// Assemble a portable overlay. Never write into a portfolio checkout.
import { cpSync, mkdirSync, copyFileSync } from "node:fs";
const root = "results/portfolio";
mkdirSync(root + "/src/pages/tools", { recursive: true });
copyFileSync(
  "integration/marina.astro",
  root + "/src/pages/tools/marina.astro",
);
cpSync("site", root + "/public/tools/marina-editor", { recursive: true });
console.log("Staged Astro overlay in " + root);
