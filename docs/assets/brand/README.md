# tolva brand assets

The tolva mark is a hopper (_tolva_ in Spanish) with a sieve line and a lit dot under the spout: a
factory at night, lit by sodium lamps and LEDs. The default theme is dark.

## Palette

| Token     | Hex       | Use                                                          |
| --------- | --------- | ------------------------------------------------------------ |
| night     | `#070B14` | dark ground, app icon tile                                   |
| pipe      | `#18233A` | dark surfaces, borders                                       |
| card      | `#0D1526` | dark cards                                                   |
| sodium    | `#FFB547` | mark, primary accent, primary buttons (text on it `#03060C`) |
| ice       | `#A8E6FF` | links, focus rings, status on dark; the lit dot on dark      |
| steam     | `#E6EEF7` | text on dark                                                 |
| muted     | `#8C9BB4` | secondary text on dark                                       |
| ink       | `#0B1220` | text on light, mark on light                                 |
| amber-700 | `#B45309` | links and accent on light (for contrast)                     |
| paper     | `#F7F7F5` | light ground                                                 |

The light theme uses ink text on paper, amber-700 links, and the mark on light.

## Type

- Headings and the wordmark: [Oxanium](https://fonts.google.com/specimen/Oxanium) 600 and 700. The
  wordmark is "tolva" in lowercase, 700, letter spacing -0.01em. The social preview also uses 800
  for the headline and 500 for the sub line.
- Body and UI: [Inter](https://fonts.google.com/specimen/Inter) 400, 500, and 600.
- Code: [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) 500.

The wordmark and all social preview text are outlined to paths in the SVG files, so they render
the same without the fonts installed.

## Mark usage

- Clear space around the mark and the lockup is at least 1/4 of the mark height.
- Minimum size is 16px; below 32px use `favicon.svg`, which has strokes aligned to a 16px grid.
- The lockup is the mark, a gap of 0.28em, and the wordmark, vertically centred on the mark;
  the wordmark font size is 3/4 of the mark height.
- Do not recolour, rotate, stretch, or add effects to the mark. Use only these variants:
  - app icon: night tile, sodium strokes, ice dot
  - on dark: sodium strokes, ice dot, no tile
  - on light: ink strokes, sodium dot, no tile
  - monochrome: one colour (`currentColor`)

## Files

| File                   | Contents                                                         |
| ---------------------- | ---------------------------------------------------------------- |
| `mark-app.svg`         | app icon: mark on the rounded night tile                         |
| `mark-dark.svg`        | mark for dark grounds                                            |
| `mark-light.svg`       | mark for light grounds                                           |
| `mark-mono.svg`        | single-colour mark in `currentColor`                             |
| `lockup-dark.svg`      | mark and wordmark for dark grounds                               |
| `lockup-light.svg`     | mark and wordmark for light grounds                              |
| `favicon.svg`          | app icon tuned for 16px                                          |
| `favicon.ico`          | 16, 32, and 48px, rendered from `favicon.svg`                    |
| `apple-touch-icon.png` | 180px, full-bleed night square (iOS rounds the corners)          |
| `icon-192.png`         | 192px, rendered from `mark-app.svg`                              |
| `icon-512.png`         | 512px, rendered from `mark-app.svg`                              |
| `avatar.svg`           | 500px full-bleed square for the org avatar and GitHub App logo   |
| `avatar.png`           | 500px, rendered from `avatar.svg`                                |
| `og.svg`               | 1280×640 social preview: night plant, lockup, headline, sub line |
| `og.png`               | 1280×640, rendered from `og.svg`                                 |

The PNG and ICO files were rendered with rsvg-convert 2.61, packed with ImageMagick, and compressed
with pngquant. Re-render them after changing an SVG.

## License

The assets are licensed under the ISC license, the same as the repository (see
[LICENSE](../../../LICENSE)). The fonts are licensed under the SIL Open Font License and are not
bundled here.
