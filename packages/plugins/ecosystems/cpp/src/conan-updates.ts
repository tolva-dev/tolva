import {
  blobUpdates,
  type ChangedLines,
  type DependencyUpdate,
  type DependencyUpdateReader,
  type Entry,
} from '@tolva/plugin';
import { conanUpstream } from './conan.ts';

const reference = /(?<![\w./-])([a-z0-9_][a-z0-9_.+-]*)\/(\d[\w.+-]*)(?=[@#"'\s,)\]]|$)/gm;

/** Conan references (`zlib/1.3.1`) bumped in conanfiles and conan.lock, compared from ConanCenter's recipes. */
export const conanUpdates: DependencyUpdateReader = {
  ecosystem: 'conan',
  name: 'ConanCenter',
  read: (file) =>
    /(^|\/)(conanfile\.(txt|py)|conan\.lock)$/.test(file.path) ? referenceUpdates(file) : [],
  references: (name) => [`find_package(${name}`, `#include <${name}/`, `${name}::`],
  ignore: ['**/conanfile.txt', '**/conanfile.py', '**/conan.lock'],
  upstream: conanUpstream,
};

/** The `name/version` references a conanfile or lockfile lists; ranges and `*` patterns are skipped. */
export function conanReferences(text: string): Entry[] {
  return [...text.matchAll(reference)].map(
    ([, name = '', version = '']) => [name, version] as const,
  );
}

function referenceUpdates(file: ChangedLines): DependencyUpdate[] {
  const hunks = { ...file, base: file.removed.join('\n'), head: file.added.join('\n') };
  return (
    blobUpdates(file, 'conan', conanReferences) ??
    blobUpdates(hunks, 'conan', conanReferences) ??
    []
  );
}
