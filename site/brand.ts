import type { StarlightUserConfig } from '@astrojs/starlight/types';
import { manifestFile } from './scripts/brand/assets.ts';

const fonts =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500&family=Oxanium:wght@600;700&display=swap';

const night = '#070B14';

type BrandConfig = Pick<
  StarlightUserConfig,
  'title' | 'logo' | 'favicon' | 'customCss' | 'components' | 'head'
>;

/**
 * Every brand choice of the site in one place, with src/styles/brand.css for colors and font
 * families: the title, the logo, the icons, the social preview, the fonts, and dark as the default
 * theme. The icon files are copied from docs/assets/brand by scripts/brand/assets.ts.
 */
export function brand(site: string, base: string): BrandConfig {
  const served = (file: string) => `${base.replace(/\/$/, '')}/${file}`;
  return {
    title: 'tolva',
    logo: {
      dark: '../docs/assets/brand/lockup-dark.svg',
      light: '../docs/assets/brand/lockup-light.svg',
      replacesTitle: true,
    },
    favicon: '/favicon.svg',
    customCss: ['./src/styles/brand.css'],
    components: { ThemeProvider: './src/components/ThemeProvider.astro' },
    head: [...iconTags(served), ...socialTags(new URL(served('og.png'), site).href), ...fontTags()],
  };
}

function iconTags(served: (file: string) => string): BrandConfig['head'] & object {
  return [
    { tag: 'link', attrs: { rel: 'icon', href: served('favicon.ico'), sizes: '32x32' } },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: served('apple-touch-icon.png') } },
    { tag: 'link', attrs: { rel: 'manifest', href: served(manifestFile) } },
    { tag: 'meta', attrs: { name: 'theme-color', content: night } },
  ];
}

function socialTags(image: string): BrandConfig['head'] & object {
  return [
    { tag: 'meta', attrs: { property: 'og:image', content: image } },
    { tag: 'meta', attrs: { property: 'og:image:width', content: '1280' } },
    { tag: 'meta', attrs: { property: 'og:image:height', content: '640' } },
    { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
    { tag: 'meta', attrs: { name: 'twitter:image', content: image } },
  ];
}

function fontTags(): BrandConfig['head'] & object {
  return [
    { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
    {
      tag: 'link',
      attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true },
    },
    { tag: 'link', attrs: { rel: 'stylesheet', href: fonts } },
  ];
}
