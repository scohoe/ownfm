import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const docsDir = path.join(root, "site", "docs");
const expectedPages = [
  "index.html",
  "404.html",
  "status/index.html",
  "deployment/index.html",
  "architecture/index.html",
  "station-rules/index.html",
  "schema/index.html",
  "database/index.html",
  "api/index.html",
  "m3u-tuner/index.html",
  "faq/index.html",
  "development/index.html",
];
const errorMarkers = [
  "ReferenceError:",
  "exports is not defined",
  "This page crashed",
];

const errors = [];
for (const relativePath of expectedPages) {
  const absolutePath = path.join(docsDir, relativePath);
  if (!existsSync(absolutePath)) {
    errors.push(`Missing generated page: site/docs/${relativePath}`);
    continue;
  }

  const html = readFileSync(absolutePath, "utf8");
  for (const marker of errorMarkers) {
    if (html.includes(marker)) {
      errors.push(
        `Generated page contains runtime error "${marker}": site/docs/${relativePath}`,
      );
    }
  }

  if (process.env.DOCS_URL && !html.includes(process.env.DOCS_URL)) {
    errors.push(
      `Generated page does not use DOCS_URL=${process.env.DOCS_URL}: site/docs/${relativePath}`,
    );
  }
}

if (!process.env.DOCS_URL) {
  console.warn(
    "DOCS_URL is not set; generated canonical URLs use the documented placeholder.",
  );
}

if (errors.length > 0) {
  console.error(
    `Documentation artifact check failed:\n- ${errors.join("\n- ")}`,
  );
  process.exit(1);
}

console.log(
  `Documentation artifact check passed (${expectedPages.length} pages, no runtime-error screens).`,
);
