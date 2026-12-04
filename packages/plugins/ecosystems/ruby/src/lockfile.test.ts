import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { gemfileLock } from './lockfile.ts';

const gemfile = [
  "source 'https://rubygems.org'",
  "gem 'rails', '~> 7.1'",
  'gem "puma"',
  'group :test do',
  "  gem 'rspec-rails'",
  'end',
].join('\n');

const lock = [
  'GEM',
  '  remote: https://rubygems.org/',
  '  specs:',
  '    nokogiri (1.16.0-arm64-darwin)',
  '      racc (~> 1.4)',
  '    nokogiri (1.16.0-x86_64-linux)',
  '    rails (7.1.3)',
  '    racc (1.7.3)',
  '',
  'PLATFORMS',
  '  x86_64-linux',
  '',
  'DEPENDENCIES',
  '  rails (~> 7.1)',
  '  rspec-rails!',
  '',
  'BUNDLED WITH',
  '   2.5.6',
].join('\n');

describe('Gemfile.lock', () => {
  it('reads the specs, once per version across platforms', () => {
    expect(gemfileLock.parse?.(lock)).toEqual([
      { name: 'nokogiri', version: '1.16.0' },
      { name: 'rails', version: '7.1.3' },
      { name: 'racc', version: '1.7.3' },
    ]);
  });

  it('expects a lockfile beside a Gemfile, unless the repository is a gem', async () => {
    expect(await gemfileLock.expected?.(memoryFs({ Gemfile: gemfile }))).toEqual(['Gemfile.lock']);
    const gem = memoryFs({ Gemfile: gemfile, 'app.gemspec': '' });
    expect(await gemfileLock.expected?.(gem)).toEqual([]);
  });

  it('names gems of the Gemfile its DEPENDENCIES do not list', async () => {
    expect(await gemfileLock.unlocked?.(lock, memoryFs({ Gemfile: gemfile }))).toEqual(['puma']);
  });
});
