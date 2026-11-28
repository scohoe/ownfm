# OwnFM — To-Do (living list)

## Player page options (web + Android)
- [x] Apply `player` settings (autoplay broadcast, default volume, show stream URL, theme) in the web Player page.
- [ ] Apply remaining player options consistently on StationDetail (currently its own inline player).
- [ ] Persist player options per-user (not just global) when user accounts enabled.
- [ ] Android: mirror player options (autoplay, volume, theme) in connected + standalone modes.
- [x] Theme switching (6 themes incl. light/dark/system) wired to CSS variables, with a visual picker.

## User accounts & security
- [x] Production refuses open mode/default secrets; require admin for settings, users, and connection administration.
- [x] Encrypt media-server credentials at rest with AES-256-GCM and automatic legacy migration (API responses are write-only).
- [ ] Automated credential-encryption key rotation.
- [ ] Password reset flow (email not available for self-hosted; admin reset + optional recovery code).
- [ ] JWT in httpOnly cookie instead of localStorage (XSS hardening) for web.
- [x] Rate limiting on /api/auth/login and OpenSubsonic authentication (process-local; shared store needed for multi-replica deployments).
- [ ] CSRF protection if moving to cookies.
- [ ] Audit log for user/settings changes.

## Stream quality
- [ ] Apply stream quality to cached transcodes (not just Icecast encoder) if re-encoding cached MP3s.
- [ ] Per-station quality override.
- [ ] Adaptive bitrate option for personal mode (client-side).

## Other
- [ ] Emby connector (M7).
- [ ] Dayparting (M7).
- [x] ICY now-playing metadata (M7) — mount exposes `StreamTitle`; web pages display current track.
- [ ] RDS metadata (M7).
- [ ] Top-of-hour idents (M7).
- [ ] Android M6b remaining parity (connected-mode UI implemented; standalone/scheduler/TV UX still open).

## Broadcast metadata (2026-11-20)
- [x] pollIcyMetadata now reads Icecast admin stats (current source title) instead of the first ICY block, fixing stale/wrong track labels caused by Icecast burst buffer.
- [x] Poll interval reduced to 3s; /nowplaying staleness window 60s.
- [x] indTrackByIcyTitle now normalizes unicode (NFKC) and falls back to title-only matching.
- [x] Admin-stats parsing now only trusts the matching mount's `<source>` block (no cross-mount/global title fallback).
- [x] findTrackByIcyTitle gained a loose punctuation/whitespace fallback for smart quotes and other separator differences.
- [x] ICY state now tracks `lastSeen` separately from track start; staleness window reduced to 15s based on last poll (fixes track drift after 60s).
- [x] Admin-stats titles are double-decoded to handle `&amp;#8217;`-style double encoding.
