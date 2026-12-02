import starlight from '@astrojs/starlight';
import { defineConfig, passthroughImageService } from 'astro/config';
import { brand } from './brand.ts';
import { brandAssets } from './scripts/brand/assets.ts';
import { pageLinks } from './scripts/links/links.ts';

const repository = 'https://github.com/tolva-dev/tolva';

// The GitHub Pages project site unless SITE_URL and SITE_BASE name a custom domain (SITE_BASE=/).
const site = process.env.SITE_URL || 'https://tolva-dev.github.io';
const base = process.env.SITE_BASE || '/tolva';

export default defineConfig({
  site,
  base,
  // sharp is not installed (pnpm-workspace.yaml), so images are served as they are.
  image: { service: passthroughImageService() },
  markdown: { remarkPlugins: [pageLinks(base)] },
  integrations: [
    brandAssets(),
    starlight({
      ...brand(site, base),
      description: 'Deterministic checks find the work, agents handle only the rest.',
      social: [{ icon: 'github', label: 'GitHub', href: repository }],
      editLink: { baseUrl: `${repository}/edit/main/site/` },
      sidebar: [
        { label: 'Getting started', items: [{ autogenerate: { directory: 'getting-started' } }] },
        { label: 'Concepts', items: [{ autogenerate: { directory: 'concepts' } }] },
        { label: 'Guides', items: [{ autogenerate: { directory: 'guides' } }] },
        { label: 'Reference', items: [{ autogenerate: { directory: 'reference' } }] },
        {
          label: 'Contributing',
          items: [
            { label: 'Contributing guide', link: `${repository}/blob/main/CONTRIBUTING.md` },
            { label: 'Design documents', link: `${repository}/tree/main/docs/design` },
          ],
        },
      ],
    }),
  ],
});
