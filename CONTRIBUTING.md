# Contributing to OwnFM

## Branching

- Work in PRs against `main` (private repo; feature branches `feat/…`, `fix/…`, `chore/…`).
- One milestone (or a well-bounded slice of one) per PR — see `docs/plan.md`.

## Conventional Commits

Messages follow [Conventional Commits](https://www.conventionalcommits.org/) with a
milestone scope, e.g.:

```
feat(m1): subsonic connector with fixture tests
fix(m2): icecast mount dropping silence between dayparted playlists
docs(m0): schema contract for cross-platform StationRules
chore(m6): bump media3 to 1.x
```

## Contract rules (important for schema changes)

`StationRules` / `Track` are a cross-platform contract shared by the server
(TypeScript) and the Android app (Kotlin). Any change:

1. MUST update `docs/schema.md` in the same PR,
2. MUST update both platform implementations — or explicitly note one as pending
   with a tracked issue,
3. MUST NOT break the **two-mode guarantee**: broadcast stations stay live
   24/7, personal timelines stay endless and non-repeating.

## Tests

- Connector work ships fixture tests (recorded API payloads) — no live media server required.
- Scheduler work ships unit tests for repeat windows, weights, and pool-size guardrails.
- Every milestone adds a `docker compose config -q` pass; server CI runs typecheck + tests automatically once `server/package.json` exists.
