import {
  blobUpdates,
  keyedUpdates,
  keyLine,
  type ChangedLines,
  type DependencyUpdateReader,
  type Entry,
} from '@tolva/plugin';
import { pubUpstream } from './pub.ts';

/** Packages pubspec.lock locks from pub.dev, diffed from the archives pub.dev publishes. */
export const pubUpdates: DependencyUpdateReader = {
  ecosystem: 'pub',
  name: 'pub.dev',
  read: (file) => (/(^|\/)pubspec\.lock$/.test(file.path) ? lockedUpdates(file) : []),
  references: (name) => [`package:${name}/`],
  ignore: ['**/pubspec.yaml'],
  upstream: pubUpstream,
};

/** The pub.dev packages of a whole pubspec.lock, by their two-space indented names. */
export function hostedEntries(text: string): Entry[] {
  const blocks = text.split(/\r?\n(?= {2}\S)/).slice(1);
  return blocks.flatMap((block) => {
    const name = /^ {2}([\w]+):/.exec(block)?.[1];
    const version = /\n {4}version: "?([^"\s]+)"?/.exec(block)?.[1];
    const hosted =
      /\n {4}source: hosted/.test(block) && /url: "?https:\/\/pub\.(dev|dartlang\.org)/.test(block);
    return name && version && hosted ? [[name, version] as const] : [];
  });
}

const hunkLines = { key: keyLine(/^name: ([\w]+)$/), version: /^version: "?([^"\s]+)"?$/ };

function lockedUpdates(file: ChangedLines) {
  return blobUpdates(file, 'pub', hostedEntries) ?? keyedUpdates(file, 'pub', hunkLines);
}
