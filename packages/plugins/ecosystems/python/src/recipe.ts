import { ciRun, ciStep, type CiRecipe, type FileSystem } from '@tolva/plugin';

const pytest = 'pytest --junitxml=reports/junit.xml --cov --cov-report=lcov:reports/lcov.info';

export const pytestRecipe: CiRecipe = {
  id: 'python-pytest',
  applies: async (facts, fs) =>
    facts.languages.includes('python') &&
    (await mentions(
      fs,
      ['pyproject.toml', 'requirements.txt', 'requirements-dev.txt', 'setup.cfg'],
      'pytest',
    )),
  actions: ['actions/setup-python', 'astral-sh/setup-uv'],
  reports: async () => ({ lcov: 'reports/lcov.info', junit: 'reports/junit.xml' }),
  steps: async (fs, facts, pin) => {
    const versionFile = (await fs.read('.python-version')) !== undefined;
    const setup = ciStep([
      `uses: ${pin('actions/setup-python')}`,
      'with:',
      versionFile ? '  python-version-file: .python-version' : "  python-version: '3.13'",
    ]);
    if (facts.packageManagers.includes('uv'))
      return [
        ...setup,
        ...ciStep([`uses: ${pin('astral-sh/setup-uv')}`]),
        ...ciRun('Install', 'uv sync'),
        ...ciRun('Test with JUnit and coverage', `uv run --with pytest-cov ${pytest}`),
      ];
    const requirements =
      (await fs.read('requirements.txt')) !== undefined ? '-r requirements.txt' : '-e .';
    return [
      ...setup,
      ...ciRun('Install', `pip install ${requirements} pytest pytest-cov`),
      ...ciRun('Test with JUnit and coverage', pytest),
    ];
  },
};

async function mentions(fs: FileSystem, paths: string[], word: string): Promise<boolean> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return texts.some((text) => text?.includes(word));
}
