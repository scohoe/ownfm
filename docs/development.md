# OwnFM — Development guide

## Contents

- [Prerequisites](#prerequisites)
- [Repository](#repository)
- [Server development](#server-development)
- [Web development](#web-development)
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

Monorepo: `server/`, `web/`, `android/`, `engine/`, `docs/`.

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

## Android development

```bash
cd android
./gradlew assembleDebug
./gradlew lint
```

Open `android/` in Android Studio for Compose previews and device runs.

## Engine development

See [engine/README.md](../engine/README.md). To test Liquidsoap in isolation:

```bash
docker exec ownfm-liquidsoap-1 sh -c 'timeout 15 liquidsoap /tmp/test.liq'
```

## Testing conventions

- Connector work ships fixture tests (recorded API payloads) — no live server.
- Scheduler work ships unit tests for repeat windows, weights, pool guardrails.
- Every milestone adds a `docker compose config -q` pass.
- Server CI: typecheck + tests. Web CI: typecheck + build.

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
cd android && ./gradlew assembleDebug && ./gradlew lint
docker compose up -d --build
docker compose logs -f server
docker compose logs -f liquidsoap
docker compose down
git log --oneline -10
```
