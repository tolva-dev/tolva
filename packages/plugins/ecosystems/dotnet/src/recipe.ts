import { ciRun, ciStep, type CiRecipe, type FileSystem } from '@tolva/plugin';

export const dotnetRecipe: CiRecipe = {
  id: 'dotnet',
  applies: async (facts) => facts.languages.includes('csharp'),
  actions: ['actions/setup-dotnet'],
  reports: async (fs) => ({
    ...((await projectsReference(fs, 'coverlet.collector')) && {
      lcov: 'reports/coverage.cobertura.xml',
    }),
    ...((await projectsReference(fs, 'JunitXml.TestLogger')) && { junit: 'reports/junit' }),
  }),
  steps: async (fs, _facts, pin) => {
    const coverage = await projectsReference(fs, 'coverlet.collector');
    const junit = await projectsReference(fs, 'JunitXml.TestLogger');
    const flags = [
      coverage ? '--collect:"XPlat Code Coverage" --results-directory reports/coverage' : '',
      junit ? '--logger "junit;LogFilePath=$PWD/reports/junit/{assembly}.xml"' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return [
      ...ciStep([
        `uses: ${pin('actions/setup-dotnet')}`,
        'with:',
        (await fs.read('global.json')) !== undefined
          ? '  global-json-file: global.json'
          : "  dotnet-version: '10.0.x'",
      ]),
      ...ciRun('Test with JUnit and coverage', `dotnet test ${flags}`.trim()),
      ...(coverage ? collectCoverage : []),
    ];
  },
};

const collectCoverage = ciRun(
  'Collect coverage',
  'find reports/coverage -name coverage.cobertura.xml | head -n 1 | xargs -I{} cp {} reports/coverage.cobertura.xml',
);

export async function projectsReference(fs: FileSystem, packageName: string): Promise<boolean> {
  const projects = await fs.glob('**/*.{csproj,fsproj}');
  const texts = await Promise.all(projects.map((path) => fs.read(path)));
  return texts.some((text) => text?.includes(`"${packageName}"`));
}
