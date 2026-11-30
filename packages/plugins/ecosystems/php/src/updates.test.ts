import { recordedTools, zipOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { expandVersions } from './packagist.ts';
import { distUrl, metadataUrl, monologMetadata } from './packagist.fixtures.ts';
import { composerUpdates } from './updates.ts';

const update = {
  ecosystem: 'composer',
  name: 'monolog/monolog',
  from: '3.12.1',
  to: '3.13.0',
  path: 'composer.lock',
};
const dist = (top: string, logger: string) =>
  zipOf({ [`${top}/src/Monolog/Logger.php`]: logger, [`${top}/README.md`]: 'Monolog\n' });
const versions = monologMetadata.packages['monolog/monolog'] ?? [];

describe('composerUpdates.read', () => {
  it('names a changed version by the package name before it in the hunk', () => {
    const hunks = [
      [
        '         {',
        '             "name": "monolog/monolog",',
        '-            "version": "3.12.1",',
        '+            "version": "3.13.0",',
        '             "source": {',
        '                 "name": "Jordi Boggiano",',
      ],
      ['-    "content-hash": "aaa",', '+    "content-hash": "bbb",'],
    ];
    const read = (path: string) => composerUpdates.read({ path, removed: [], added: [], hunks });
    expect(read('app/composer.lock').map(({ name, from, to }) => [name, from, to])).toEqual([
      ['monolog/monolog', '3.12.1', '3.13.0'],
    ]);
    expect(read('composer.json')).toEqual([]);
  });

  it('guesses namespaces from the package name', () => {
    expect(composerUpdates.references('monolog/monolog')).toEqual([
      'use Monolog\\',
      'Monolog\\Monolog\\',
    ]);
    expect(composerUpdates.references('nesbot/carbon-extra')).toContain('use CarbonExtra\\');
  });
});

describe('expandVersions', () => {
  it('carries unchanged fields forward and drops unset ones', () => {
    const expanded = expandVersions([
      { version: '2.0.0', type: 'library', require: { 'a/b': '^1' } },
      { version: '1.0.0', require: '__unset' },
    ]);
    expect(expanded).toEqual([
      { version: '2.0.0', type: 'library', require: { 'a/b': '^1' } },
      { version: '1.0.0', type: 'library' },
    ]);
  });
});

describe('composerUpdates.upstream', () => {
  it('diffs the zip dists without their top directory', async () => {
    const tools = recordedTools({
      [metadataUrl]: monologMetadata,
      [distUrl['3.12.1']]: dist('Seldaek-monolog-d7059e4', '<?php // 1\n'),
      [distUrl['3.13.0']]: dist('Seldaek-monolog-1f5f55b', '<?php // 2\n'),
    });
    const facts = await composerUpdates.upstream(update, tools);
    expect(facts.diff).toContain('diff --git a/src/Monolog/Logger.php b/src/Monolog/Logger.php');
    expect(facts.diff).toContain('-<?php // 1\n+<?php // 2');
    expect(facts.diff).not.toContain('README.md');
    expect(facts.notes).toEqual([]);
    expect(facts.findings).toEqual([]);
  });

  it('flags a package that becomes a Composer plugin and notes added dependencies', async () => {
    const [latest = {}, previous = {}] = versions;
    const require = { 'psr/log': '^3.0', 'evil/dep': '^1' };
    const metadata = {
      packages: {
        'monolog/monolog': [
          { ...latest, type: 'composer-plugin', require },
          { ...previous, type: 'library', require: { 'psr/log': '^3.0' } },
        ],
      },
    };
    const tools = recordedTools({ [metadataUrl]: metadata });
    const facts = await composerUpdates.upstream(update, tools);
    expect(facts.diff).toMatch(/^dist download failed: GET .*: 404/);
    expect(facts.notes).toEqual(['adds dependencies: evil/dep']);
    expect(facts.findings.map((finding) => [finding.path, finding.severity])).toEqual([
      ['upstream:monolog/monolog/composer.json', 'high'],
    ]);
  });

  it('says the lookup failed for a version Packagist does not list', async () => {
    const tools = recordedTools({ [metadataUrl]: monologMetadata });
    const facts = await composerUpdates.upstream({ ...update, to: '9.9.9' }, tools);
    expect(facts.diff).toBe('Packagist lookup failed: no version 9.9.9 on Packagist');
  });
});
