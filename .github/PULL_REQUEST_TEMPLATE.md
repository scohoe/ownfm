<!--
Milestone PRs: title as `feat(Mx): ...`, and think about the contract before the code:
- schema changes (StationRules/Track): MUST be reflected in docs/schema.md and both
  platform implementations (server TS + android Kotlin) in the same PR
- the two-mode guarantee must hold: broadcast stays live, personal stays endless
-->

## What

<!-- one or two sentences; link the milestone section of docs/plan.md -->

## Milestone

- [ ] M0 repo bootstrap
- [ ] M1 backend core + Subsonic
- [ ] M2 broadcast engine
- [ ] M3 web player UI
- [ ] M4 Jellyfin + Plex connectors
- [ ] M5 OpenSubsonic subset + M3U/tuner
- [ ] M6 Android app
- [ ] M7 Emby / ICY / dayparting

## Acceptance criteria

<!-- paste the milestone's acceptance criteria from docs/plan.md and tick them -->

- [ ]

## Contract checklist (schema-affecting PRs only)

- [ ] `docs/schema.md` updated
- [ ] server TS schema updated
- [ ] android Kotlin schema updated (or noted as pending with a tracked issue)
