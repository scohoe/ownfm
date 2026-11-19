# OwnFM landing page

A single, self-contained static site — **no build step, no framework, no CDN
dependencies**. Upload the folder to any static web host (nginx, Apache,
Netlify, Cloudflare Pages, GitHub Pages, or your own server) and it just works.

## Files

| File | Purpose |
|---|---|
| `index.html` | All page content and section markup |
| `styles.css` | Theme, layout, animations (dark + light themes) |
| `script.js` | Theme toggle, mobile nav, copy button, reveal animations |
| `assets/ownfm.svg` | Brand mark (a copy of the repo's `ownfm.svg`) |

## Deploy

Copy the **contents** of this folder (not the folder itself) to your site root:

```bash
scp -r site/* user@your-host:/var/www/ownfm/
# or: rsync -av site/ user@your-host:/var/www/ownfm/
```

`index.html`, `styles.css`, `script.js`, and `assets/` must sit next to each
other. Relative paths are used throughout.

To preview locally: open `site/index.html` in a browser, or run
`python3 -m http.server 8080` from this folder and visit `http://localhost:8080`.

## Before you publish: check the links

Every outbound URL lives in `index.html`. Search for `github.com/scohoe/ownfm`
and replace the owner/name if the repo moves. The important ones:

| What | Current target | Where in `index.html` |
|---|---|---|
| Download buttons (3×) | `https://github.com/scohoe/ownfm/releases/latest` | nav CTA, hero, CTA section, footer |
| Docs | `https://github.com/scohoe/ownfm/tree/main/docs` | nav, hero, footer |
| Deployment guide | `.../docs/deployment.md` | quick start, footer |
| API / schema docs | `.../docs/api.md`, `.../docs/schema.md` | footer |
| Quick start anchor | `.../ownfm#quick-start-docker` | CTA section |
| Issues / Contributing | `.../issues`, `.../CONTRIBUTING.md` | footer |

> The `/releases/latest` URL works as soon as you publish your first GitHub
> Release. Until then it redirects to the repository's Releases tab, which is
> still a sensible destination.

If you'd rather serve docs alongside the landing page, point the "Docs" links
at your own host instead.

## Branding

- **Colors / theme:** edit the CSS variables in `:root` (dark) and
  `html[data-theme="light"]` at the top of `styles.css`. The accent gradient is
  `--grad`.
- **Logo:** `assets/ownfm.svg` (the inline SVG in the header/hero is animated;
  update both if you change the mark).
- **Copy:** all text lives in `index.html`.
- **License line:** the footer reads `Free & open source · GPL-3.0`, matching
  the repo's [LICENSE](../LICENSE). Change it if the license ever changes.

## Optional: GitHub Pages instead of your own host

In the repo: **Settings → Pages → Source: Deploy from a branch → main → /site**.
The page then appears at `https://scohoe.github.io/ownfm/`. Relative assets
work there too.
