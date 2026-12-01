---
title: "Development guide"
description: "Local setup, testing, documentation, and contribution workflow."
sidebar_label: "Development"
sidebar_position: 1
---

# OwnFM — Development guide

## Contents

- [Prerequisites](#prerequisites)
- [Repository](#repository)
- [Server development](#server-development)
- [Web development](#web-development)
- [Documentation website](#documentation-website)
- [Android development](#android-development)
- [Engine development](#engine-development)
- [Testing conventions](#testing-conventions)
- [Adding a connector](#adding-a-connector)
- [Adding a station rule type](#adding-a-station-rule-type)
- [Code style](#code-style)
- [Debugging](#debugging)
- [Useful commands](#useful-commands)

## Prerequisites

- Node.js ≥ 22.5
- npm
- Docker + Docker Compose (for full stack / engine)
- Android Studio + JDK 17 (for Android)
- A media server (Navidrome/Subsonic, Jellyfin, or Plex) for live testing

## Repository

Monorepo: `server/`, `web/`, `android/`, `engine/`, `docs/`, and `docs-site/`.

## Server development

```bash
cd server
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run test:watch  # vitest
npm run dev         # tsx watch src/index.ts
npm run build       # tsc
npm start           # node dist/index.js
```

- Tests use in-memory SQLite (`:memory:`) and recorded connector fixtures.
- `buildApp(opts)` in `src/app.ts` accepts `db`, `connectorFactory`, `playlistDir`,
  `cacheTracks` for test injection.

## Web development

```bash
cd web
npm install
npm run typecheck   # tsc --noEmit
npm run build       # tsc -b && vite build
npm run dev         # vite dev server
npm run preview     # preview built bundle
```

## Documentation website

The public docs are built with Docusaurus. Markdown source lives in `docs/`; the
site configuration and theme live in `docs-site/`.

```bash
npm run docs:install
npm run docs:dev       # http://localhost:3000/docs/
npm run docs:build     # output: site/docs/ + artifact check
npm run docs:check     # repeat the generated-artifact check
npm run docs:serve     # preview the production build
```

Set `DOCS_URL` to the production origin before the final build so canonical URLs
and the sitemap are correct. The build writes to `site/docs/`; upload the contents
of `site/` to publish the landing page and documentation together. See
[docs-site/README.md](https://github.com/scohoe/ownfm/blob/main/docs-site/README.md)
for web-server examples.

## Android development

```bash
cd android
./gradlew assembleDebug
./gradlew lint
```

Open `android/` in Android Studio for Compose previews and device runs.

## Engine development

See the [engine README](https://github.com/scohoe/ownfm/blob/main/engine/README.md).
To test Liquidsoap in isolation:

```bash
docker exec ownfm-liquidsoap-1 sh -c 'timeout 15 liquidsoap /tmp/test.liq'
```

## Testing conventions

- Connector work ships fixture tests (recorded API payloads) — no live server.
- Scheduler work ships unit tests for repeat windows, weights, pool guardrails.
- Every milestone adds a `docker compose config -q` pass.
- Server CI: typecheck + tests. Web CI: typecheck + build. Docs CI: typecheck +
  static build plus the generated-artifact check.
- There are no web UI or Android unit/instrumentation tests yet; add coverage
  when changing player, settings, or Android playback behavior.
- The docs build uses the standard Docusaurus webpack/SSG pipeline. The
  experimental v4/Rspack pipeline currently produces mixed ESM/CommonJS output
  under this ESM monorepo and must not be re-enabled without artifact testing.

## Adding a connector

1. Create `server/src/connectors/<name>.ts` implementing `Connector`.
2. Register in `connectors/index.ts` (type + factory).
3. Add zod enum value in `stations/schema.ts` (`ConnectionType`).
4. Add fixture tests under `server/tests/`.
5. Update `docs/schema.md` if the `Track` model changes.

## Adding a station rule type

1. Add to `RuleType` union in `connectors/types.ts`.
2. Add to `RULE_TYPES` array in `stations/schema.ts`.
3. Implement resolution in the connector's `resolvePool`/`resolveRule`.
4. Update Android `RuleSpec` handling and docs.

## Code style

- TypeScript strict mode; ESLint not configured — rely on `tsc`.
- Conventional Commits with milestone scope: `feat(m7): ...`.
- One milestone (or bounded slice) per PR.

## Debugging

- Server logs: `docker compose logs -f server` or `npm run dev` output.
- Liquidsoap: `docker compose logs -f liquidsoap`.
- Icecast: `docker compose logs -f icecast`.
- Health: `curl http://localhost:4550/healthz`.
- Metrics: `curl http://localhost:4550/api/metrics`.

## Useful commands

```bash
cd server && npm run typecheck && npm test && npm run build
cd web && npm run typecheck && npm run build
npm run docs:typecheck && npm run docs:build
cd android && ./gradlew assembleDebug && ./gradlew lint
docker compose up -d --build
docker compose logs -f server
docker compose logs -f liquidsoap
docker compose down
git log --oneline -10
```
