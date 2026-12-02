import type { StarlightUserConfig } from '@astrojs/starlight/types';

const fonts =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@500&family=Space+Grotesk:wght@500;700&display=swap';

/**
 * Every brand choice of the site in one place, with src/styles/brand.css for colors and font
 * families: the title, the logo, the favicon, the fonts, and dark as the default theme. The favicon
 * is a placeholder until the brand assets land; add `logo: { dark, light }` with them.
 */
export const brand = {
  title: 'tolva',
  favicon: '/favicon.svg',
  customCss: ['./src/styles/brand.css'],
  components: { ThemeProvider: './src/components/ThemeProvider.astro' },
  head: [
    { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
    {
      tag: 'link',
      attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: true },
    },
    { tag: 'link', attrs: { rel: 'stylesheet', href: fonts } },
  ],
} satisfies Pick<
  StarlightUserConfig,
  'title' | 'logo' | 'favicon' | 'customCss' | 'components' | 'head'
>;
