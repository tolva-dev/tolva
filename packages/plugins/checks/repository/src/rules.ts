import { outputOf, signalOf, type Rule } from '@tolva/core';
import { repositoryFiles } from './files.ts';

export const missingLicense: Rule = {
  id: 'repository/missing-license',
  summary: 'Repositories without a license file',
  aspect: 'maintainability',
  severity: 'medium',
  uses: [repositoryFiles.id],
  detect: (input) => {
    if (outputOf(input, repositoryFiles).root.some((name) => /^(licen[cs]e|copying)/i.test(name)))
      return [];
    const spec = {
      target: { kind: 'repository', id: '.' },
      location: null,
      message: 'No license file',
      key: [],
    };
    return [signalOf(missingLicense, 'repository', { ...spec, fixable: 'none' })];
  },
};

export const missingReadme: Rule = {
  id: 'repository/missing-readme',
  summary: 'Repositories without a README',
  aspect: 'usability',
  severity: 'low',
  uses: [repositoryFiles.id],
  brief:
    'Write a README.md that says what the repository is for and how to install, use, and develop it, based only on the code and its configuration.',
  detect: (input) => {
    if (outputOf(input, repositoryFiles).root.some((name) => /^readme/i.test(name))) return [];
    const spec = {
      target: { kind: 'repository', id: '.' },
      location: null,
      message: 'No README',
      key: [],
    };
    return [signalOf(missingReadme, 'repository', { ...spec, fixable: 'agent' })];
  },
};
