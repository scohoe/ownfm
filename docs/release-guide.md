# OwnFM — Release guide

A practical checklist for publishing and maintaining a self-hostable OwnFM
release. It covers the three things that need to line up: the **license**, the
**source release**, and the **container images**.

---

## 0. Scope the first release

OwnFM **0.1.1** is the current published public preview (`v0.1.0` shipped
2026-12-03; `v0.1.1` on 2026-12-15 fixed its Docker `latest` tagging and doc
URLs). Broadcast/personal modes, the web player, and Android connected mode are
available; Android standalone and some M7 features remain open. Do not frame
the `0.x` line as a "1.0 stable" release.

- Release tag: **`v0.1.1`** (next patch: bump every surface below to the new
  version before tagging). The tag must match the root, `server/`, `web/`, and
  `docs-site/` package versions, Android `versionName`, and the landing-page pill.
- Use [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH`.
  - `PATCH` — bug fixes only.
  - `MINOR` — new features, backwards-compatible.
  - `MAJOR` — breaking changes (schema, API, station rule contract).
- Reserve `v1.0.0` for when the two-mode guarantee, Android standalone, and the
  M7 items are done and the docs say "stable".

---

## 1. License decision (complete)

GPL-3.0 has already been selected and applied across the repository. The
comparison below is retained as decision context; new releases must keep the
license file, README, and landing-page footer aligned.

| License        | What it means                                                                                                                  | Trade-off                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MIT**        | Do almost anything, including closed-source forks and commercial hosting.                                                      | Maximum adoption, no protection against someone repackaging OwnFM as a proprietary product. No explicit patent grant.                                          |
| **GPL-3.0**    | Modifications you distribute must also be GPL-3.0 ("copyleft").                                                                | Strong protection for the codebase; well understood; companies are comfortable with it. **Network/SaaS use does _not_ require publishing your modifications.** |
| **AGPL-3.0**   | GPL-3.0 **plus** the network clause: if users interact with a modified version over a network, you must offer that source too. | Best defense against someone running a closed-source hosted OwnFM service. Some companies/users avoid AGPL entirely.                                           |
| **Apache-2.0** | MIT-like permissive terms with an explicit patent grant.                                                                       | Good for enterprise adoption; no copyleft.                                                                                                                     |

**Decision for OwnFM: GPL-3.0.** It protects a self-hosted project from closed
forks, is familiar to operators, and is now applied across the repo. If the
specific worry later becomes someone hosting a modified OwnFM as a closed SaaS,
consider **AGPL-3.0** — that is the gap GPL leaves open.

Applied already:

1. `LICENSE` contains the full GNU GPL v3 text (from gnu.org).
2. The **License** section of `README.md` points to it.
3. The footer of `site/index.html` reads "Free & open source · GPL-3.0".

Optional: add SPDX headers (`// SPDX-License-Identifier: GPL-3.0`) to source
files — not required to enforce the license.

> Note on dependencies: Icecast and Liquidsoap run as **separate containers**;
> their software and image licenses remain their own and do not change OwnFM's
> license. React is MIT and Android Media3 is Apache-2.0. Keep third-party
> notices if you start bundling those binaries into your own image.

---

## 2. Pre-flight checklist

- [ ] **Clean up the working tree.** Commit, stash, or discard in-progress edits
      first so the tag points at a known state.
- [x] **Public visibility.** The GitHub repository and the `ownfm`,
      `ownfm-icecast`, and `ownfm-liquidsoap` GHCR packages are public
      (verified anonymously pullable for `0.1.0`).
- [x] **CI green.** `.github/workflows/ci.yml` must pass: formatting, release metadata,
      server typecheck + tests, web typecheck + build, docs typecheck + build +
      artifact check, `docker compose config -q`, production-image smoke test,
      and Android lint.
- [ ] **Fresh-clone smoke test.** From a clean clone: `cp .env.example .env`,
      replace all placeholders, `docker compose up -d --build`, verify `/healthz`,
      Icecast status page, creating a connection, and starting one broadcast +
      one personal station.
- [ ] **Version consistency.** Run `npm run release:check`. It verifies root,
      `server/`, `web/`, and `docs-site/` manifests, Android `versionName`, the
      landing-page pill, the dated changelog heading, and the tag when present.
- [x] **CHANGELOG.md** — keep the dated `## [0.1.1] - 2026-12-15` and
      `## [0.1.0] - 2026-12-03` sections and entries under
      "Added / Changed / Fixed / Security".
- [ ] **Docs state.** Update the status line near the top of `README.md`,
      `docs/status.md`, the milestone table, and `docs/agent-handoff.md` so they
      don't promise unfinished features as shipped.
- [ ] **Security defaults.** Confirm `.env.example` does not contain real
      secrets; production checklist in `docs/deployment.md` is accurate
      (`ADMIN_PASSWORD`, `JWT_SECRET`, `BROADCAST_PROXY_SECRET`,
      `CREDENTIALS_ENCRYPTION_KEY`, Icecast passwords, login throttling, TLS proxy).
- [x] **License:** GPL-3.0 — `LICENSE`, README, and site footer are aligned.
- [ ] **Decide artifacts:** source tag, container image, Android APK/AAB.

---

## 3. Cut the source release

```bash
# 1. commit the pre-flight changes, then tag (shown for v0.1.1)
git tag -a v0.1.1 -m "OwnFM v0.1.1 — public preview patch"
git push origin v0.1.1

# 2. create the GitHub Release (curated notes from RELEASE_NOTES.md)
gh release create v0.1.1 --title "OwnFM v0.1.1" --notes-file RELEASE_NOTES.md
```

If you use the workflow below, it creates the GitHub Release for you — just
push the tag and skip step 2. Always attach or link:

- the **Quick start** (`README.md` §Quick start),
- the **Deployment guide** (`docs/deployment.md`),
- the **container image** tag (same version number),
- checksums if you upload binary artifacts directly.

---

## 4. Container image — the "whole Docker thing"

### How the current image is built

The release contains three self-contained images:

- `ghcr.io/scohoe/ownfm` — multi-stage server build containing both the API and
  built web UI. It uses locked dependencies, a digest-pinned Node base, a non-root
  user, and a `/healthz` health check.
- `ghcr.io/scohoe/ownfm-icecast` — digest-pinned Icecast 2.4.4 with the OwnFM XML
  template and safe credential-rendering entrypoint baked in.
- `ghcr.io/scohoe/ownfm-liquidsoap` — digest-pinned Liquidsoap 2.4.6 with the
  graceful supervisor baked in.

Build and test all three locally:

```bash
docker compose build
docker compose config -q
docker compose -f docker-compose.release.yml config -q
bash scripts/smoke-container.sh ownfm-server:dev
bash scripts/smoke-stack.sh docker-compose.yml local
```

The container smoke test verifies authentication, throttling, and credential
encryption. The stack smoke test boots all three services with non-default
secrets and verifies server health, Icecast admin access, and Liquidsoap
configuration. It does not prove audio output; verify a real mount and track
transition separately before release.

### Where to publish

| Registry                                                                             | Pros                                                                                               | Cons                                                                          |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **GHCR** (`ghcr.io/scohoe/ownfm`, `ownfm-icecast`, `ownfm-liquidsoap`) — recommended | Free public images, authenticates with the built-in `GITHUB_TOKEN`, version tags tied to git tags. | If the repo is private, make all three packages public once.                  |
| Docker Hub                                                                           | Familiar to many users; widely mirrored.                                                           | Separate account/token; anonymous pull rate limits; another secret to manage. |

### Automated publish on tags

`.github/workflows/release.yml` does this on every `v*` tag:

- verifies tag/version/changelog consistency, typechecks, tests, builds the app
  and docs, validates both Compose files, smoke-tests the server and full stack,
  and runs Android lint,
- sets up QEMU + Buildx and publishes all three images for **amd64 and arm64**,
- logs into GHCR with `GITHUB_TOKEN`,
- tags each image with the version, major/minor, and commit SHA using
  `docker/metadata-action`; `latest` is applied only to stable `1.x`+ tags, so
  the `0.x` preview line is never the default `latest`,
- pushes an SBOM and build provenance with each image,
- pulls the published images and smoke-tests the standalone release Compose file,
- creates the GitHub Release using `RELEASE_NOTES.md` as the body and attaches the standalone
  `docker-compose.release.yml` plus the example environment (published as
  `default.env.example`, since GitHub renames dotfiles in Release assets) only
  after all checks succeed.

Required repo settings: **Settings → Actions → General → Workflow permissions →
Read and write permissions**. For the first release, also verify under
**Settings → Packages** that `ownfm`, `ownfm-icecast`, and `ownfm-liquidsoap`
are **Public** (done for `0.1.0`; later releases inherit package visibility).

Users consume a fixed version without building or cloning the repository:

```bash
curl -fLO https://github.com/scohoe/ownfm/releases/download/v0.1.1/docker-compose.release.yml
curl -fLo .env.example https://github.com/scohoe/ownfm/releases/download/v0.1.1/default.env.example
cp .env.example .env
# Replace every required secret in .env.
docker compose -f docker-compose.release.yml up -d
```

### Standalone deployment

`docker-compose.release.yml` contains no build contexts or host bind mounts. All
engine assets travel inside the published sidecar images; only the two persistent
named volumes are mounted. A separate `.env` file is still required so operators
can configure secrets, URLs, and ports.

---

## 5. Android artifacts

CI already runs `./gradlew lint`. For a release build:

```bash
cd android
./gradlew assembleRelease     # APK
./gradlew bundleRelease       # AAB for Play
```

- Create a dedicated **upload signing keystore**; never commit it. Keep it in
  CI secrets or local secure storage and back it up — losing it means you
  can't update the app.
- Attach the signed APK to the GitHub Release for sideloading, and/or use
  Play Console internal testing for the AAB.
- Document which OwnFM server version the app targets.

---

## 6. After publishing

- Verify the version pill in `site/index.html` (`v0.1.1`) and redeploy the
  landing page. The download buttons point at `/releases/latest`, which
  resolves to the newest non-prerelease GitHub Release once it is published.
- Verify all three published image tags in `docs/deployment.md`.
- Announce the release and watch Issues for install/setup problems.
- Fix forward with `v0.1.1` patches; don't retag or overwrite a published image
  version.

---

## TL;DR — recommended order

1. **GPL-3.0 is in place** (`LICENSE` + README + site footer).
2. Commit everything, verify all versions match the release (`0.1.1`), green CI,
   clean-environment smoke tests via the release workflow.
3. Push the tag (`v0.1.1`) → the release workflow publishes all three GHCR images,
   smoke-tests the standalone stack, and creates the GitHub Release.
4. All three GHCR packages are public; attach a signed Android APK when that
   artifact is adopted.
5. Update the landing page version, rebuild `site/docs/`, redeploy, and share
   the link.
