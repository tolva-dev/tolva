import {
  ciComment,
  ciRun,
  ciScript,
  filesMention,
  type CiRecipe,
  type FileSystem,
} from '@tolva/plugin';

const junit = 'reports/junit.xml';
const cobertura = 'reports/cobertura.xml';
const coverageFlags = '-DCMAKE_C_FLAGS=--coverage -DCMAKE_CXX_FLAGS=--coverage';
const vcpkgToolchain =
  '-DCMAKE_TOOLCHAIN_FILE="$VCPKG_INSTALLATION_ROOT/scripts/buildsystems/vcpkg.cmake"';

/** CMake builds with gcov instrumentation, CTest writes JUnit, and gcovr turns the counts into Cobertura. */
export const cmakeRecipe: CiRecipe = {
  id: 'cpp-cmake',
  applies: async (_facts, fs) => (await fs.read('CMakeLists.txt')) !== undefined,
  actions: [],
  reports: async () => ({ junit, lcov: cobertura }),
  steps: async (fs) => [
    ...((await registersTests(fs)) ? [] : missingTests),
    ...ciRun('Configure', await configureCommand(fs)),
    ...ciRun('Build', 'cmake --build build --parallel'),
    ...ciScript('Test with JUnit', [
      'mkdir -p reports',
      `ctest --test-dir build --output-on-failure --output-junit "$PWD/${junit}"`,
    ]),
    ...ciScript(
      'Coverage',
      [`pipx run gcovr --root . --exclude 'build/' --cobertura ${cobertura} build`],
      true,
    ),
  ],
};

const missingTests = ciComment([
  'Tests: register them with enable_testing() (or include(CTest)) and add_test() in CMakeLists.txt,',
  'so CTest runs them and writes JUnit for tolva.',
]);

async function registersTests(fs: FileSystem): Promise<boolean> {
  const lists = await fs.glob('**/CMakeLists.txt');
  return (
    (await filesMention(fs, lists, 'enable_testing')) ||
    (await filesMention(fs, lists, 'include(CTest)'))
  );
}

/** A Debug build with gcov counters, through the runner's vcpkg when the project has a manifest. */
async function configureCommand(fs: FileSystem): Promise<string> {
  const vcpkg = (await fs.read('vcpkg.json')) !== undefined;
  return [
    'cmake -B build -DCMAKE_BUILD_TYPE=Debug',
    coverageFlags,
    ...(vcpkg ? [vcpkgToolchain] : []),
  ].join(' ');
}
