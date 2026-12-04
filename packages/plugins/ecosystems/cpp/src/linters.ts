import type { FileSystem, LinterSpec } from '@tolva/plugin';

/** CMake variables that run clang-tidy, cppcheck, or cpplint with every compile. */
const cmakeLinters = /\bCMAKE_(?:C|CXX)_(?:CLANG_TIDY|CPPCHECK|CPPLINT)\b/;

/** clang-tidy, clang-format, and cpplint configuration, or a linter CMake runs with each compile. */
export const cppLinter: LinterSpec = {
  language: 'cpp',
  configs: ['.clang-tidy', '.clang-format', '_clang-format', 'CPPLINT.cfg'],
  inline: cmakeRunsLinter,
};

async function cmakeRunsLinter(fs: FileSystem): Promise<boolean> {
  const paths = (await fs.glob('{CMakeLists.txt,CMakePresets.json,cmake/*.cmake}')).slice(0, 50);
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return texts.some((text) => cmakeLinters.test(text ?? ''));
}
