import { readFileSync } from "node:fs";

const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

/** Single runtime version source shared by API integrations and health metadata. */
export const APP_VERSION = packageJson.version;
