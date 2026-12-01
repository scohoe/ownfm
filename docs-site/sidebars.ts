import type { SidebarsConfig } from '@docusaurus/plugin-content-docs';

const sidebars: SidebarsConfig = {
  docsSidebar: [
    'intro',
    'status',
    {
      type: 'category',
      label: 'Getting started',
      items: ['deployment'],
    },
    {
      type: 'category',
      label: 'Using OwnFM',
      items: ['station-rules', 'm3u-tuner', 'faq'],
    },
    {
      type: 'category',
      label: 'Reference',
      items: ['api'],
    },
    {
      type: 'category',
      label: 'Architecture & data',
      items: ['architecture', 'schema', 'database'],
    },
    {
      type: 'category',
      label: 'Contributing',
      items: ['development'],
    },
  ],
};

export default sidebars;
