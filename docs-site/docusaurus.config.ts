import { themes as prismThemes } from 'prism-react-renderer';
import type { Config } from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

// Override this at build time when the production domain is known:
//   PowerShell: $env:DOCS_URL = 'https://ownfm.example.com'; npm run docs:build
//   bash:       DOCS_URL=https://ownfm.example.com npm run docs:build
const siteUrl = process.env.DOCS_URL ?? 'https://your-domain.example';

const config: Config = {
  title: 'OwnFM',
  tagline: 'Your music. Your radio. 24/7.',
  favicon: 'img/favicon.svg',

  // Keep the standard webpack/SSG pipeline. The experimental v4/Rspack worker
  // pipeline currently emits mixed CommonJS/ESM under this ESM monorepo and can
  // finish with runtime-error pages in the generated HTML.
  url: siteUrl,
  baseUrl: '/docs/',
  trailingSlash: true,

  organizationName: 'scohoe',
  projectName: 'ownfm',

  onBrokenLinks: 'throw',
  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      {
        docs: {
          // Keep the documentation as the single source of truth in docs/.
          path: '../docs',
          routeBasePath: '/',
          sidebarPath: './sidebars.ts',
          include: [
            'index.md',
            'status.md',
            'deployment.md',
            'architecture.md',
            'station-rules.md',
            'schema.md',
            'database.md',
            'api.md',
            'm3u-tuner.md',
            'faq.md',
            'development.md',
          ],
          editUrl: ({ docPath }) =>
            `https://github.com/scohoe/ownfm/edit/main/docs/${docPath}`,
          showLastUpdateAuthor: false,
          showLastUpdateTime: true,
        },
        blog: false,
        theme: {
          customCss: './src/css/custom.css',
        },
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    image: 'img/social-card.png',
    colorMode: {
      respectPrefersColorScheme: true,
      defaultMode: 'dark',
    },
    navbar: {
      title: 'OwnFM',
      logo: {
        alt: 'OwnFM logo',
        src: 'img/logo.svg',
        width: 32,
        height: 32,
      },
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'docsSidebar',
          position: 'left',
          label: 'Documentation',
        },
        {
          href: 'https://github.com/scohoe/ownfm',
          label: 'GitHub',
          position: 'right',
        },
        { href: '/', label: 'Website', position: 'right' },
      ],
    },
    footer: {
      style: 'dark',
      links: [
        {
          title: 'Documentation',
          items: [
            { label: 'Introduction', to: '/' },
            { label: 'Deployment', to: '/deployment' },
            { label: 'HTTP API', to: '/api' },
          ],
        },
        {
          title: 'Project',
          items: [
            { label: 'Development', to: '/development' },
            {
              label: 'GitHub repository',
              href: 'https://github.com/scohoe/ownfm',
            },
          ],
        },
        {
          title: 'More',
          items: [
            { label: 'Website', href: '/' },
            { label: 'GitHub', href: 'https://github.com/scohoe/ownfm' },
            {
              label: 'License (GPL-3.0)',
              href: 'https://github.com/scohoe/ownfm/blob/main/LICENSE',
            },
          ],
        },
      ],
      copyright: `Copyright © ${new Date().getFullYear()} OwnFM contributors. Built with Docusaurus.`,
    },
    prism: {
      theme: prismThemes.github,
      darkTheme: prismThemes.oneDark,
      additionalLanguages: [
        'bash',
        'json',
        'kotlin',
        'powershell',
        'sql',
        'yaml',
      ],
    },
  } satisfies Preset.ThemeConfig,
};

export default config;
