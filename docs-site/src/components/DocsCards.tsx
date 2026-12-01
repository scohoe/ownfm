import type { ReactNode } from 'react';
import Link from '@docusaurus/Link';

import styles from './DocsCards.module.css';

const cards = [
  {
    title: 'Project status',
    description:
      'Current capabilities, validation results, release readiness, and remaining work.',
    to: '/status',
    icon: '📊',
  },
  {
    title: 'Deployment',
    description:
      'Run OwnFM with Docker Compose and configure it for production.',
    to: '/deployment',
    icon: '🚀',
  },
  {
    title: 'Architecture',
    description:
      'How connectors, schedulers, clients, and the broadcast engine connect.',
    to: '/architecture',
    icon: '🧩',
  },
  {
    title: 'HTTP API',
    description: 'REST endpoints, authentication, and the OpenSubsonic subset.',
    to: '/api',
    icon: '🔌',
  },
  {
    title: 'Station rules',
    description:
      'Build stations with include/exclude rules, weights, and caps.',
    to: '/station-rules',
    icon: '🎛️',
  },
  {
    title: 'Data model',
    description: 'The cross-platform StationRules and Track contract.',
    to: '/schema',
    icon: '🗄️',
  },
  {
    title: 'Development',
    description: 'Workspace setup, testing, documentation, and contributions.',
    to: '/development',
    icon: '💻',
  },
];

export default function DocsCards(): ReactNode {
  return (
    <section className={styles.grid} aria-label="Documentation topics">
      {cards.map((card) => (
        <Link className={styles.card} key={card.to} to={card.to}>
          <span className={styles.icon} aria-hidden="true">
            {card.icon}
          </span>
          <h3 className={styles.title}>{card.title}</h3>
          <span className={styles.description}>{card.description}</span>
          <span className={styles.more}>Read more →</span>
        </Link>
      ))}
    </section>
  );
}
