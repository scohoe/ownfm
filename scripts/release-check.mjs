import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (path) =>
  readFileSync(new URL(path, root), "utf8").replace(/\r\n/g, "\n");
const json = (path) => JSON.parse(read(path));

const errors = [];
const version = json("package.json").version;
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  errors.push(
    `root package.json version must be stable semver, received ${version}`,
  );
}

for (const path of [
  "server/package.json",
  "web/package.json",
  "docs-site/package.json",
]) {
  const packageVersion = json(path).version;
  if (packageVersion !== version) {
    errors.push(`${path} is ${packageVersion}, expected ${version}`);
  }
}

const gradle = read("android/app/build.gradle.kts");
const androidVersion = gradle.match(/versionName\s*=\s*"([^"]+)"/)?.[1];
if (androidVersion !== version) {
  errors.push(
    `android/app/build.gradle.kts is ${androidVersion ?? "missing"}, expected ${version}`,
  );
}

if (!read("site/index.html").includes(`v${version}`)) {
  errors.push(`site/index.html does not advertise v${version}`);
}

if (
  !new RegExp(`^OWNFM_VERSION=${version.replaceAll(".", "\\.")}$`, "m").test(
    read(".env.example"),
  )
) {
  errors.push(`.env.example must set OWNFM_VERSION=${version}`);
}

const releaseCompose = read("docker-compose.release.yml");
for (const image of ["ownfm", "ownfm-icecast", "ownfm-liquidsoap"]) {
  if (
    !releaseCompose.includes(
      `image: ghcr.io/scohoe/${image}:\${OWNFM_VERSION:-${version}}`,
    )
  ) {
    errors.push(
      `docker-compose.release.yml must default ${image} to version ${version}`,
    );
  }
}
if (
  releaseCompose.includes("./engine/") ||
  /^\s+build:/m.test(releaseCompose)
) {
  errors.push(
    "docker-compose.release.yml must not require build contexts or engine bind mounts",
  );
}
if (read("docker-compose.yml").includes("./engine/")) {
  errors.push("docker-compose.yml must not bind-mount repository engine files");
}
if (
  !read("scripts/smoke-stack.sh").includes(`health.version === "${version}"`)
) {
  errors.push(`scripts/smoke-stack.sh must expect version ${version}`);
}

const changelog = read("CHANGELOG.md");
const releaseHeading = new RegExp(
  `^## \\[${version.replaceAll(".", "\\.")}\\] - (\\d{4}-\\d{2}-\\d{2})(?: .*)?$`,
  "m",
);
if (!releaseHeading.test(changelog)) {
  errors.push(
    `CHANGELOG.md needs a dated heading: ## [${version}] - YYYY-MM-DD`,
  );
}

const tag = process.env.RELEASE_TAG ?? process.env.GITHUB_REF_NAME ?? "";
if (tag.startsWith("v") && tag !== `v${version}`) {
  errors.push(`release tag ${tag} does not match package version v${version}`);
}

if (errors.length > 0) {
  console.error(`Release metadata check failed:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}

console.log(
  `Release metadata is consistent at ${version}${tag ? ` (${tag})` : ""}.`,
);
