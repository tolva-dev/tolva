import {
  blobUpdates,
  keyedEntries,
  keyedUpdates,
  type ChangedLines,
  type DependencyUpdateReader,
  type KeyedLines,
} from '@tolva/plugin';
import { githubTagsUpstream } from './github-tags.ts';

/** SwiftPM packages pinned in Package.resolved, diffed from the source archives of their GitHub tags. */
export const swiftUpdates: DependencyUpdateReader = {
  ecosystem: 'swift',
  name: 'SwiftPM',
  read: (file) => (/(^|\/)Package\.resolved$/.test(file.path) ? pinUpdates(file) : []),
  references: (name) => [`import ${moduleGuess(name)}`],
  ignore: ['**/Package.swift'],
  upstream: githubTagsUpstream,
};

/** A package's repository without its scheme and `.git`: `github.com/apple/swift-nio`. */
function repositoryName(location: string): string {
  return location
    .replace(/^[a-z+]+:\/\//, '')
    .replace(/^git@([^:]+):/, '$1/')
    .replace(/\/$/, '')
    .replace(/\.git$/, '');
}

const pinLines: KeyedLines = {
  key: (line) => {
    const location = /^"(?:location|repositoryURL)" ?: ?"([^"]+)"/.exec(line)?.[1];
    return location === undefined ? undefined : repositoryName(location);
  },
  version: /^"version" ?: ?"([^"]+)"/,
};

function pinUpdates(file: ChangedLines) {
  return (
    blobUpdates(file, 'swift', (text) => keyedEntries(text, pinLines)) ??
    keyedUpdates(file, 'swift', pinLines)
  );
}

/** The module a package most likely exports: `swift-argument-parser` → `ArgumentParser`. */
function moduleGuess(name: string): string {
  const repository = (name.split('/').at(-1) ?? name).replace(/^swift-/i, '');
  return repository
    .split(/[-_.]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
}
