import { tableUpdates, type DependencyUpdateReader } from '@tolva/plugin';
import { cratesUpstream } from './crates.ts';

/** crates.io packages locked in Cargo.lock, diffed from their published `.crate` archives. */
export const cargoUpdates: DependencyUpdateReader = {
  ecosystem: 'cargo',
  name: 'crates.io',
  read: (file) => (/(^|\/)Cargo\.lock$/.test(file.path) ? tableUpdates(file, 'cargo') : []),
  references: (name) => {
    const crate = name.replaceAll('-', '_');
    return [`${crate}::`, `extern crate ${crate}`];
  },
  ignore: ['**/Cargo.toml'],
  upstream: cratesUpstream,
};
