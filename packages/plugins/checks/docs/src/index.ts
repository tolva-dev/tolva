import { outputOf, signalOf, type Module, type Plugin, type Rule } from '@tolva/core';
import { codeMetrics } from '@tolva/plugin';
import { markdown } from './markdown.ts';
import { commentDensity, docCoverage } from './measured.ts';

export { commentDensity, docCoverage } from './measured.ts';

const sections = [
  {
    name: 'installation',
    words: ['install', 'getting started', 'setup', 'quick start', 'quickstart'],
  },
  { name: 'usage', words: ['usage', 'example', 'how to use', 'commands'] },
];

export const brokenLink: Rule = {
  id: 'docs/broken-link',
  summary: 'Relative links in Markdown that point to files that do not exist',
  aspect: 'usability',
  severity: 'low',
  uses: [markdown.id],
  brief:
    'Fix each broken link: point it to where the file moved, or remove the link when the target is gone. Do not create placeholder files.',
  detect: (input) =>
    outputOf(input, markdown)
      .links.filter((link) => !link.exists)
      .map((link) =>
        signalOf(brokenLink, 'docs', {
          target: { kind: 'file', id: link.path },
          location: { path: link.path, startLine: link.line },
          message: `Link to ${link.target} points to a missing file`,
          value: { target: link.target },
          key: [link.path, link.target],
          fixable: 'agent',
        }),
      ),
};

export const readmeSections: Rule = {
  id: 'docs/readme-sections',
  summary: 'READMEs without installation or usage sections',
  aspect: 'usability',
  severity: 'low',
  uses: [markdown.id],
  brief:
    'Add the missing README sections, based only on the code, its manifests, and its CI: how to install or set it up, and how to use it with a short example.',
  detect: (input) => {
    const readme = outputOf(input, markdown).readme;
    if (!readme) return [];
    return sections
      .filter(
        (section) =>
          !readme.headings.some((heading) => section.words.some((word) => heading.includes(word))),
      )
      .map((section) =>
        signalOf(readmeSections, 'docs', {
          target: { kind: 'file', id: readme.path },
          location: { path: readme.path, startLine: 1 },
          message: `README has no ${section.name} section`,
          value: { section: section.name },
          key: [section.name],
          fixable: 'agent',
        }),
      );
  },
};

export const docs: Module = {
  id: 'docs',
  summary:
    'Documentation: broken relative links, README sections, and comment density and doc coverage measured by tolva-metrics',
  appliesTo: () => true,
  providers: [markdown, codeMetrics],
  rules: [brokenLink, readmeSections, commentDensity, docCoverage],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-docs', modules: [docs] };

export default plugin;
