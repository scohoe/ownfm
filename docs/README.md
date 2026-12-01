# OwnFM documentation

The public documentation is written in Markdown/MDX in this folder and built
with [Docusaurus](https://docusaurus.io/). The Docusaurus app lives in
[`docs-site/`](../docs-site/).

## Documentation map

| Document                             | Purpose                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------- |
| [index.md](index.md)                 | Introduction and quick start                                            |
| [status.md](status.md)               | Current capabilities, validation, release readiness, and remaining work |
| [deployment.md](deployment.md)       | Docker and production deployment                                        |
| [station-rules.md](station-rules.md) | Station rule authoring                                                  |
| [m3u-tuner.md](m3u-tuner.md)         | Plex, Jellyfin, and Subsonic client setup                               |
| [faq.md](faq.md)                     | Frequently asked questions                                              |
| [api.md](api.md)                     | HTTP and OpenSubsonic API reference                                     |
| [architecture.md](architecture.md)   | Runtime architecture and data flow                                      |
| [schema.md](schema.md)               | Cross-platform data contract                                            |
| [database.md](database.md)           | SQLite schema                                                           |
| [development.md](development.md)     | Contributor setup and workflow                                          |

The files above are included in the Docusaurus site. The other Markdown files in
this folder are repository-only maintainer notes and are deliberately excluded
from the public build:

- `agent-handoff.md` — internal implementation history and local environment details
- `plan.md` — implementation plan and agent instructions
- `release-guide.md` — maintainer release checklist
- `testing-working-model.md` — historical end-to-end QA notes
- `todo.md` — internal task list

## Preview and build

From the repository root:

```bash
npm run docs:install
npm run docs:dev       # http://localhost:3000/docs/
npm run docs:build     # static output in site/docs/ + artifact check
npm run docs:check     # repeat the generated-artifact check
npm run docs:serve     # preview the production build
```

Before the final build, set the production origin so canonical URLs and the
sitemap use the real domain:

```bash
# PowerShell
$env:DOCS_URL = 'https://ownfm.example.com'
npm run docs:build
Remove-Item Env:DOCS_URL
```

```bash
# bash/zsh
DOCS_URL=https://ownfm.example.com npm run docs:build
```

The build writes directly to `site/docs/`. Upload the **contents** of `site/` to
the web server root to publish the landing page and docs together, or upload only
`site/docs/` to an existing `/docs/` directory. See
[`docs-site/README.md`](../docs-site/README.md) for web-server configuration and
deployment details.

## Repository-level references

- [README.md](../README.md) — project overview, configuration, and quick start
- [CONTRIBUTING.md](../CONTRIBUTING.md) — contribution and contract rules
- [.env.example](../.env.example) — environment configuration template
