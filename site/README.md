# OwnFM landing page

A static landing page with a generated Docusaurus documentation site in `docs/`.
The landing page itself has no build step, framework, or CDN dependencies. Build
the docs once, then upload the folder to any static web host.

## Files

| File               | Purpose                                                                     |
| ------------------ | --------------------------------------------------------------------------- |
| `index.html`       | All page content and section markup                                         |
| `styles.css`       | Theme, layout, animations (dark + light themes)                             |
| `script.js`        | Theme toggle, mobile nav, copy button, reveal animations                    |
| `assets/ownfm.svg` | Reference copy of the repo's brand mark; the page currently uses inline SVG |
| `docs/`            | Generated Docusaurus site (created by `npm run docs:build`)                 |

## Deploy

Copy the **contents** of this folder (not the folder itself) to your site root:

```bash
scp -r site/* user@your-host:/var/www/ownfm/
# or: rsync -av site/ user@your-host:/var/www/ownfm/
```

`index.html`, `styles.css`, `script.js`, `assets/`, and the generated `docs/`
directory are uploaded together. The landing page is served at `/` and the docs
at `/docs/`.

To preview locally: open `site/index.html` in a browser, or run
`python3 -m http.server 8080` from this folder and visit `http://localhost:8080`.

## Before you publish: check the links

Every link target lives in `index.html`. Search for `github.com/scohoe/ownfm`
and replace the owner/name if the repo moves. The important ones:

| What                  | Current target                                    | Where in `index.html`              |
| --------------------- | ------------------------------------------------- | ---------------------------------- |
| Release links (4×)    | `https://github.com/scohoe/ownfm/releases/latest` | nav CTA, hero, CTA section, footer |
| Docs                  | `docs/`                                           | nav, hero, footer                  |
| Project status        | `docs/status/`                                    | footer                             |
| Deployment guide      | `docs/deployment/`                                | quick start, footer                |
| API / schema docs     | `docs/api/`, `docs/schema/`                       | footer                             |
| Quick start anchor    | `.../ownfm#quick-start-docker`                    | CTA section                        |
| Issues / Contributing | `.../issues`, `.../CONTRIBUTING.md`               | footer                             |
| Support section       | `#support`                                        | nav, footer                        |
| Donation links (4×)   | Ko-fi, Buy Me a Coffee, Liberapay, Patreon        | support section, footer            |

> The `/releases/latest` URL works as soon as you publish your first GitHub
> Release. Until then it opens the repository's Releases tab. As of the
> 2026-11-29 status review, `0.1.0` was release-prepared but no tag or GitHub
> Release existed, and the repository was still private.

### Donation links

The support section and footer link to the maintainer's existing accounts:

| Platform        | URL                                |
| --------------- | ---------------------------------- |
| Ko-fi           | `https://ko-fi.com/scohoe`         |
| Buy Me a Coffee | `https://buymeacoffee.com/scohoeo` |
| Liberapay       | `https://liberapay.com/scohoe/`    |
| Patreon         | `https://patreon.com/scohoe`       |

Note the Buy Me a Coffee handle is `scohoeo` (two "o"s). The same four accounts
are listed in the root `README.md` and configured for GitHub's Sponsor button in
`.github/FUNDING.yml`; update all three when an account changes.

Before publishing the public preview, make the repository and all three GHCR
packages public. The landing page labels the version as a preview and links to
release/status information rather than promising that downloadable assets already
exist. Set the real production URL in `index.html` social metadata (`og:url` and
an `og:image`) before launch; the repository URL is not a site canonical URL.

If you'd rather serve docs alongside the landing page, point the "Docs" links
at your own host instead.

## Documentation site

The links above expect the Docusaurus site at `/docs/`. Build it from the
repository root; the output is written directly to `site/docs/`:

```bash
npm run docs:build
scp -r site/* user@your-host:/var/www/ownfm/
```

Set `DOCS_URL` to the production domain before the final build. See
[`docs-site/README.md`](../docs-site/README.md) for the URL setting and nginx/Apache
configuration.

## Branding

- **Colors / theme:** edit the CSS variables in `:root` (dark) and
  `html[data-theme="light"]` at the top of `styles.css`. The accent gradient is
  `--grad`.
- **Logo:** the header/hero use inline SVG and the favicon uses a data URI.
  `assets/ownfm.svg` is an unreferenced reference copy; update the inline SVG and
  favicon if the mark changes, or wire the asset into the page.
- **Copy:** all text lives in `index.html`.
- **License line:** the footer reads `Free & open source · GPL-3.0`, matching
  the repo's [LICENSE](../LICENSE). Change it if the license ever changes.
