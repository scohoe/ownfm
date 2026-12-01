# OwnFM documentation website

This [Docusaurus](https://docusaurus.io/) app builds the public OwnFM docs into a
static site. The Markdown source stays in [`../docs/`](../docs/); this directory
contains only the site configuration, theme, and build tooling.

- **Docusaurus:** 3.10.2 (standard webpack/SSG pipeline)
- **Base path:** `/docs/`
- **Build output:** `../site/docs/` (generated and Git-ignored)
- **Node.js:** 20 or newer (the main project requires Node.js 22.5 or newer)

## Local development

From the repository root:

```bash
npm run docs:install
npm run docs:dev
```

Open <http://localhost:3000/docs/>. The dev server reloads when files in
`../docs/`, this directory, or the theme change.

Equivalent commands from this directory are `npm install`, `npm start`, and
`npm run build`. The build writes directly to `../site/docs/` and then runs an
artifact check that rejects missing routes and Docusaurus runtime-error screens.
Run `npm run docs:check` to repeat the check without rebuilding.

## Production build

Set the production origin before building. This controls canonical URLs, social
metadata, and the sitemap; the base path remains `/docs/`.

```powershell
# PowerShell (from the repository root)
$env:DOCS_URL = 'https://ownfm.example.com'
npm run docs:build
npm run docs:check    # repeat the artifact validation without rebuilding
Remove-Item Env:DOCS_URL
```

```bash
# bash/zsh (from the repository root)
DOCS_URL=https://ownfm.example.com npm run docs:build
npm run docs:check
```

If `DOCS_URL` is omitted, the build uses `https://your-domain.example` as a
placeholder. Replace it before publishing.

Preview the built files:

```bash
npm run docs:serve
```

Then open <http://localhost:3000/docs/>.

## Upload to a web server

The build is written into the existing `site/` folder as `site/docs/`. To publish
the landing page and documentation together, upload the **contents** of `site/`,
not the folder itself:

```bash
scp -r site/* user@your-host:/var/www/ownfm/
```

To update only the documentation on a server that already hosts the landing page,
upload the contents of `site/docs/` to `/docs/`:

```bash
scp -r site/docs/* user@your-host:/var/www/ownfm/docs/
```

Keep each generated `index.html`, `assets/`, and page directory together. The
build includes a `404.html`; configure the server to use it for unknown routes.

Docusaurus generates directory-style URLs (`/docs/deployment/`). A typical nginx
configuration is:

```nginx
server {
    listen 80;
    server_name ownfm.example.com;
    root /var/www/ownfm;

    location /docs/ {
        try_files $uri $uri/ $uri/index.html =404;
    }

    error_page 404 /docs/404.html;
}
```

For Apache, place this in `/var/www/ownfm/docs/.htaccess`:

```apache
FallbackResource /docs/index.html
```

> **Serving docs alongside the OwnFM app:** If the OwnFM Node server handles
> the same hostname, route `/docs/` to the static docs directory **before** the
> application's SPA catch-all. Otherwise requests for `/docs/` can return the
> web player instead of the documentation.

## Editing the site

- Page content and front matter: [`../docs/*.md`](../docs/)
- Sidebar: [`sidebars.ts`](sidebars.ts)
- Site metadata, navbar, and footer: [`docusaurus.config.ts`](docusaurus.config.ts)
- Brand colors and typography: [`src/css/custom.css`](src/css/custom.css)
- Introduction cards: [`src/components/DocsCards.tsx`](src/components/DocsCards.tsx)
- Logo, favicon, and social card: [`static/img/`](static/img/)

Internal maintainer notes in `../docs/` are excluded by the `docs.include` list in
`docusaurus.config.ts`. Add new public pages to both that list and the sidebar.
