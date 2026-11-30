import { filesMention, type CoverageCommand, type FixCommand } from '@tolva/plugin';

const dependencyFiles = [
  'pyproject.toml',
  'requirements.txt',
  'requirements-dev.txt',
  'requirements-test.txt',
  'dev-requirements.txt',
  'setup.cfg',
  'tox.ini',
  'Pipfile',
  'uv.lock',
  'poetry.lock',
];

/**
 * pytest with coverage.py through pytest-cov, when the project depends on it. uv runs it in the
 * locked environment; otherwise the Python on PATH must already have the dependencies installed.
 */
export const pytestCoverageCommand: CoverageCommand = {
  id: 'python-pytest',
  applies: async (facts, fs) =>
    facts.languages.includes('python') && (await filesMention(fs, dependencyFiles, 'pytest-cov')),
  commands: (directory, facts) => {
    const args = ['-m', 'pytest', '--cov', `--cov-report=lcov:${directory}/lcov.info`];
    return [facts.packageManagers.includes('uv') ? uvRun(args) : python(args)];
  },
};

function uvRun(args: string[]): FixCommand {
  return { command: 'uv', args: ['run', '--frozen', 'python', ...args] };
}

function python(args: string[]): FixCommand {
  return { command: 'python', args };
}
