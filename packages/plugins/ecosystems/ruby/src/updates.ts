import { pairedUpdates, type DependencyUpdateReader } from '@tolva/plugin';
import { rubygemsUpstream } from './rubygems.ts';

const locked = /^([A-Za-z0-9][\w.-]*) \((\d[\w.]*)(?:-[\w-]+)?\)$/;

/** Gems locked in Gemfile.lock, diffed from the `.gem` files RubyGems publishes. */
export const bundlerUpdates: DependencyUpdateReader = {
  ecosystem: 'bundler',
  name: 'RubyGems',
  read: (file) =>
    /(^|\/)Gemfile\.lock$/.test(file.path) ? pairedUpdates(file, locked, 'bundler') : [],
  references: (name) =>
    [...new Set([name, name.replaceAll('-', '/')])].flatMap((path) => [
      `require '${path}'`,
      `require "${path}"`,
      `require '${path}/`,
      `require "${path}/`,
    ]),
  ignore: ['**/Gemfile', '**/*.gemspec', '**/gems.rb'],
  upstream: rubygemsUpstream,
};
