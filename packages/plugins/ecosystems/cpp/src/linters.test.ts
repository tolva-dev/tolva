import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { cppLinter } from './linters.ts';

describe('cpp linters CMake runs', () => {
  it.each([
    [{ 'CMakeLists.txt': 'set(CMAKE_CXX_CLANG_TIDY clang-tidy)' }, true],
    [{ 'cmake/lint.cmake': 'set(CMAKE_C_CPPCHECK cppcheck)' }, true],
    [{ 'CMakeLists.txt': 'project(app CXX)' }, false],
    [{ 'meson.build': "project('app', 'cpp')" }, false],
  ])('%j → %s', async (files, expected) => {
    expect(await cppLinter.inline?.(memoryFs(files))).toBe(expected);
  });
});
