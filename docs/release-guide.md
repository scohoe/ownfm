# OwnFM — Release guide

A practical checklist for taking OwnFM from "in development" to a published,
self-hostable release. It covers the three things that need to line up: the
**license**, the **source release**, and the **container image**.

---

## 0. Scope the first release

The repo is currently marked *in development* (M0–M6 landed; M7 and Android
standalone are still open). That means your first publish is best framed as a
**public preview** rather than a "1.0 stable" claim.

- Recommended first tag: **`v0.1.0`** — it already matches `version` in the root,
  `server/`, and `web/` `package.json` files.
- Use [Semantic Versioning](https://semver.org/): `MAJOR.MINOR.PATCH`.
  - `PATCH` — bug fixes only.
  - `MINOR` — new features, backwards-compatible.
  - `MAJOR` — breaking changes (schema, API, station rule contract).
- Reserve `v1.0.0` for when the two-mode guarantee, Android standalone, and the
  M7 items are done and the docs say "stable".

---

## 1. Choose a license (do this first)

A license is hard to change later because contributors' commits are already
under the old terms — pick before you accept outside contributions.

| License | What it means | Trade-off |
|---|---|---|
| **MIT** | Do almost anything, including closed-source forks and commercial hosting. | Maximum adoption, no protection against someone repackaging OwnFM as a proprietary product. No explicit patent grant. |
| **GPL-3.0** | Modifications you distribute must also be GPL-3.0 ("copyleft"). | Strong protection for the codebase; well understood; companies are comfortable with it. **Network/SaaS use does *not* require publishing your modifications.** |
| **AGPL-3.0** | GPL-3.0 **plus** the network clause: if users interact with a modified version over a network, you must offer that source too. | Best defense against someone running a closed-source hosted OwnFM service. Some companies/users avoid AGPL entirely. |
| **Apache-2.0** | MIT-like permissive terms with an explicit patent grant. | Good for enterprise adoption; no copyleft. |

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

> Note on bundled dependencies: the Icecast and Liquidsoap images your Compose
> stack uses are themselves GPL-licensed and run as **separate containers**;
> they do not change OwnFM's own license. React is MIT and Android Media3 is
> Apache-2.0. Keep third-party notices if you start bundling those binaries
> into your own image.

---

## 2. Pre-flight checklist

- [ ] **Clean up the working tree.** Commit, stash, or discard in-progress edits
      first so the tag points at a known state.
- [ ] **CI green.** `.github/workflows/ci.yml` must pass: server typecheck +
      tests, web typecheck + build, `docker compose config -q`, Android lint.
- [ ] **Fresh-clone smoke test.** From a clean clone: `cp .env.example .env`,
      `docker compose up -d --build`, verify `/healthz`, Icecast status page,
      creating a connection, and starting one broadcast + one personal station.
- [ ] **Version bump** in all three manifests: root `package.json`,
      `server/package.json`, `web/package.json`.
- [ ] **CHANGELOG.md** — rename the `## [0.1.0] — first public preview` section
      to `## [0.1.0] - YYYY-MM-DD`. A starter file is included in this repo;
      keep entries under "Added / Changed / Fixed".
- [ ] **Docs state.** Update the status line near the top of `README.md`, the
      milestone table, and `docs/agent-handoff.md` so they don't promise
      unfinished features as shipped.
- [ ] **Security defaults.** Confirm `.env.example` does not contain real
      secrets; production checklist in `docs/deployment.md` is accurate
      (`ADMIN_PASSWORD`, `JWT_SECRET`, Icecast passwords, TLS proxy).
- [x] **License:** GPL-3.0 — `LICENSE`, README, and site footer are aligned.
- [ ] **Decide artifacts:** source tag, container image, Android APK/AAB.

---

## 3. Cut the source release

```bash
# 1. commit the pre-flight changes, then tag
git tag -a v0.1.0 -m "OwnFM v0.1.0 — public preview"
git push origin v0.1.0

# 2. create the GitHub Release (auto-generated notes from merged PRs)
gh release create v0.1.0 --title "OwnFM v0.1.0" --generate-notes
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

`server/Dockerfile` is already a multi-stage build with the repo root as the
build context:

1. `webbuild` — installs `web/` deps and runs `npm run build` (Vite).
2. `build` — installs `server/` deps and compiles TypeScript.
3. `runtime` — `node:22-alpine`, production deps only, copies in both `dist`
   folders, exposes `4550`, runs `node dist/index.js`.

So one image contains **both the API and the built web UI** — exactly what a
self-hosted container service wants.

Build and test locally:

```bash
docker build -f server/Dockerfile -t ghcr.io/scohoe/ownfm:0.1.0 .
docker compose config -q
```

> Optional hardening: use `npm ci` instead of `npm install` in the Dockerfile
> so builds are reproducible from the committed lockfiles.

### Where to publish

| Registry | Pros | Cons |
|---|---|---|
| **GHCR** (`ghcr.io/scohoe/ownfm`) — recommended | Free public images, authenticates with the built-in `GITHUB_TOKEN`, version tags tied to git tags. | If the repo is private, you must manually make the package public once. |
| Docker Hub | Familiar to many users; widely mirrored. | Separate account/token; anonymous pull rate limits; another secret to manage. |

### Automated publish on tags

`.github/workflows/release.yml` (included) does this on every `v*` tag:

- checks out the repo and sets up QEMU + Buildx (so **amd64 and arm64** are
  published — useful for Raspberry Pi / ARM home servers),
- logs into GHCR with `GITHUB_TOKEN`,
- tags the image with the version and `latest` using `docker/metadata-action`,
- builds and pushes using `docker/build-push-action`,
- creates the GitHub Release with generated notes.

Required repo settings: **Settings → Actions → General → Workflow permissions →
Read and write permissions**, and (for a private repo)
**Settings → Packages → ownfm → Change visibility → Public**.

Users then consume a fixed version instead of building:

```bash
docker pull ghcr.io/scohoe/ownfm:0.1.0
```

### One important caveat for a true one-file install

The Compose stack currently mounts two engine config files from the repo:

- `engine/icecast.xml` → Icecast
- `engine/supervise.sh` → Liquidsoap

So "copy one compose file and run" won't work until those configs travel with
the image. Pick one:

1. **Keep the documented flow** — users `git clone` the repo (current quick
   start). Simplest, works today.
2. **Bake engine configs into published images** — create an `ownfm-icecast`
   and/or `ownfm-liquidsoap` image with the config files copied in, then drop
   the bind mounts. Best long-term UX.
3. **Ship a downloadable bundle** (compose + `engine/` folder as a zip/tar)
   attached to each Release.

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

- Update the version pill in `site/index.html` (`v0.1.0`) and redeploy the
  landing page. The download buttons already point at
  `/releases/latest`, so they start working the moment the Release is public.
- Add the published image tag to `docs/deployment.md`.
- Announce the release and watch Issues for install/setup problems.
- Fix forward with `v0.1.1` patches; don't retag or overwrite a published image
  version.

---

## TL;DR — recommended order

1. **GPL-3.0 is in place** (`LICENSE` + README + site footer).
2. Commit everything, bump versions to `0.1.0`, green CI, clean-clone smoke test.
3. Push tag `v0.1.0` → the release workflow publishes the GHCR image and
   creates the GitHub Release.
4. Make the GHCR package public; attach the Android APK.
5. Update the landing page version and redeploy; share the link.
