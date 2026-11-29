import {
  outputOf,
  signalOf,
  type Module,
  type Plugin,
  type Provider,
  type Rule,
} from '@tolva/core';

interface CommunityFile {
  id: string;
  name: string;
  /** Paths GitHub reads the file from: the root, .github/, and docs/. */
  candidates: string[];
  severity: Rule['severity'];
  brief: string;
}

const places = (name: string) => [name, `.github/${name}`, `docs/${name}`];

const files: CommunityFile[] = [
  {
    id: 'security-policy',
    name: 'SECURITY.md',
    candidates: places('SECURITY.md'),
    severity: 'medium',
    brief:
      'Write SECURITY.md: supported versions from the release history, and how to report a vulnerability privately (GitHub private vulnerability reporting for this repository).',
  },
  {
    id: 'contributing',
    name: 'CONTRIBUTING.md',
    candidates: places('CONTRIBUTING.md'),
    severity: 'low',
    brief:
      'Write CONTRIBUTING.md from the repository as it is: how to set up, build, test, and lint (from its scripts and CI), and how pull requests are reviewed.',
  },
  {
    id: 'code-of-conduct',
    name: 'CODE_OF_CONDUCT.md',
    candidates: places('CODE_OF_CONDUCT.md'),
    severity: 'low',
    brief:
      'Add CODE_OF_CONDUCT.md with the Contributor Covenant 2.1, reporting through the maintainers listed in the repository.',
  },
  {
    id: 'issue-templates',
    name: 'issue templates',
    candidates: ['.github/ISSUE_TEMPLATE/**'],
    severity: 'low',
    brief:
      'Add issue forms under .github/ISSUE_TEMPLATE for bug reports (version, steps, expected, actual) and feature requests, using the project’s own terms.',
  },
  {
    id: 'pull-request-template',
    name: 'pull request template',
    candidates: [
      '.github/pull_request_template.md',
      '.github/PULL_REQUEST_TEMPLATE.md',
      'pull_request_template.md',
      'docs/pull_request_template.md',
      '.github/PULL_REQUEST_TEMPLATE/**',
    ],
    severity: 'low',
    brief:
      'Add .github/pull_request_template.md asking for what changed, why, and how it was tested, following the checks the repository’s CI already runs.',
  },
];

export const communityFiles: Provider<{ present: string[]; openSource: boolean }> = {
  id: 'community-files',
  async run({ fs }) {
    const present = await Promise.all(
      files.map(async (file) => ((await anyOf(fs, file.candidates)) ? [file.id] : [])),
    );
    const license = await anyOf(fs, ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING', 'LICENCE']);
    return { present: present.flat(), openSource: license };
  },
};

export const community: Module = {
  id: 'community',
  summary: 'Community health files open-source repositories are expected to have',
  appliesTo: () => true,
  providers: [communityFiles],
  rules: files.map(ruleFor),
};

function ruleFor(file: CommunityFile): Rule {
  const rule: Rule = {
    id: `community/${file.id}`,
    summary: `Open-source repositories without ${file.name}`,
    aspect: 'usability',
    severity: file.severity,
    uses: [communityFiles.id],
    brief: file.brief,
    detect: (input) => {
      const { present, openSource } = outputOf(input, communityFiles);
      if (!openSource || present.includes(file.id)) return [];
      const spec = {
        target: { kind: 'repository', id: '.' },
        location: null,
        message: `No ${file.name}`,
        key: [],
        fixable: 'agent' as const,
      };
      return [signalOf(rule, 'community', spec)];
    },
  };
  return rule;
}

async function anyOf(
  fs: { read(path: string): Promise<string | undefined>; glob(pattern: string): Promise<string[]> },
  paths: string[],
) {
  const found = await Promise.all(
    paths.map(async (path) =>
      path.includes('*') ? (await fs.glob(path)).length > 0 : (await fs.read(path)) !== undefined,
    ),
  );
  return found.some(Boolean);
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-community', modules: [community] };

export default plugin;
