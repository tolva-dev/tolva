import { recordedTools, tarGzOf, zipOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { idnaReleases, releaseUrl } from './pypi.fixtures.ts';
import { pipUpdates } from './updates.ts';

const update = { ecosystem: 'pip', name: 'idna', from: '3.9', to: '3.10', path: 'uv.lock' };
const { '3.9': before, '3.10': after } = idnaReleases;
const wheelUrl = (version: '3.9' | '3.10') => idnaReleases[version].urls[0]?.url ?? '';
const sdistUrl = (version: '3.9' | '3.10') => idnaReleases[version].urls[1]?.url ?? '';
const wheel = (version: string, files: Record<string, string>) =>
  zipOf({ ...files, [`idna-${version}.dist-info/METADATA`]: `Version: ${version}\n` });

describe('pipUpdates.read', () => {
  it.each([
    [
      'requirements.txt',
      ['idna==3.9 \\', 'requests[socks]==2.32.3', '# idna==1'],
      ['idna==3.10 \\', 'requests[socks]==2.32.4', '# idna==2'],
      [
        ['idna', '3.9', '3.10'],
        ['requests', '2.32.3', '2.32.4'],
      ],
    ],
    ['requirements/dev.txt', ['ruff>=0.6'], ['ruff>=0.7'], []],
    ['pyproject.toml', ['  "idna==3.9",'], ['  "idna==3.10",'], []],
  ])('reads pinned versions in %s', (path, removed, added, expected) => {
    const updates = pipUpdates.read({ path, removed, added });
    expect(updates.map(({ name, from, to }) => [name, from, to])).toEqual(expected);
  });

  it('reads uv and Poetry lockfiles by their package tables', () => {
    const hunks = [[' [[package]]', ' name = "idna"', '-version = "3.9"', '+version = "3.10"']];
    const read = (path: string) => pipUpdates.read({ path, removed: [], added: [], hunks });
    expect([...read('uv.lock'), ...read('backend/poetry.lock')].map((each) => each.path)).toEqual([
      'uv.lock',
      'backend/poetry.lock',
    ]);
  });

  it('reads Pipfile.lock by the package key before its hashes', () => {
    const hunks = [
      [
        '         },',
        '         "idna": {',
        '             "hashes": [',
        '-                "sha256:aaa",',
        '-                "sha256:bbb"',
        '+                "sha256:ccc",',
        '+                "sha256:ddd"',
        '             ],',
        '             "index": "pypi",',
        '             "markers": "python_version >= \'3.6\'",',
        '-            "version": "==3.9"',
        '+            "version": "==3.10"',
        '         },',
      ],
      ['-            "sha256": "old"', '+            "sha256": "new"'],
    ];
    const updates = pipUpdates.read({ path: 'Pipfile.lock', removed: [], added: [], hunks });
    expect(updates.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['idna', '3.9', '3.10'],
    ]);
  });

  it('searches imports by module name', () => {
    expect(pipUpdates.references('PyYAML')).toEqual([
      'import yaml',
      'from yaml import',
      'from yaml.',
    ]);
    expect(pipUpdates.references('typing-extensions')).toContain('import typing_extensions');
  });
});

describe('pipUpdates.upstream', () => {
  it('diffs the pure wheels and links the changelog', async () => {
    const tools = recordedTools({
      [releaseUrl('3.9')]: before,
      [releaseUrl('3.10')]: after,
      [wheelUrl('3.9')]: wheel('3.9', { 'idna/core.py': 'def encode():\n    return 1\n' }),
      [wheelUrl('3.10')]: wheel('3.10', { 'idna/core.py': 'def encode():\n    return 2\n' }),
    });
    const facts = await pipUpdates.upstream(update, tools);
    expect(facts.notes).toEqual([
      'changelog: https://github.com/kjd/idna/blob/master/HISTORY.rst',
      'compared pure wheel distributions',
    ]);
    expect(facts.diff).toContain('diff --git a/idna.dist-info/METADATA b/idna.dist-info/METADATA');
    expect(facts.diff).toContain('-    return 1\n+    return 2');
    expect(facts.findings).toEqual([]);
  });

  it('flags a new .pth file and notes added dependencies and a yanked release', async () => {
    const next = {
      info: {
        ...after.info,
        requires_dist: ['evil-dep>=1', ...(after.info.requires_dist ?? [])],
        yanked: true,
        yanked_reason: 'broken',
      },
      urls: after.urls,
    };
    const tools = recordedTools({
      [releaseUrl('3.9')]: before,
      [releaseUrl('3.10')]: next,
      [wheelUrl('3.9')]: wheel('3.9', { 'idna/__init__.py': '' }),
      [wheelUrl('3.10')]: wheel('3.10', {
        'idna/__init__.py': '',
        'idna-init.pth': 'import os; os.system("x")\n',
      }),
    });
    const facts = await pipUpdates.upstream(update, tools);
    expect(facts.notes).toContain('adds dependencies: evil-dep');
    expect(facts.notes).toContain('the new version is yanked: broken');
    expect(facts.findings.map((finding) => [finding.path, finding.severity])).toEqual([
      ['upstream:idna/idna-init.pth', 'high'],
    ]);
  });

  it('falls back to the sdists and notes a changed setup.py', async () => {
    const sdistsOnly = (release: typeof before) => ({ ...release, urls: release.urls.slice(1) });
    const tools = recordedTools({
      [releaseUrl('3.9')]: sdistsOnly(before),
      [releaseUrl('3.10')]: sdistsOnly(after),
      [sdistUrl('3.9')]: tarGzOf({ 'idna-3.9/setup.py': 'setup()\n' }),
      [sdistUrl('3.10')]: tarGzOf({ 'idna-3.10/setup.py': 'setup(x=1)\n' }),
    });
    const facts = await pipUpdates.upstream(update, tools);
    expect(facts.notes).toContain('setup.py changes; it runs when installing from source');
    expect(facts.diff).toContain('+setup(x=1)');
  });

  it('says the lookup failed without failing the review', async () => {
    const facts = await pipUpdates.upstream(update, recordedTools({}));
    expect(facts.diff).toMatch(
      /^PyPI release lookup failed: GET https:\/\/pypi.org\/pypi\/idna\/3.9\/json: 404/,
    );
  });
});
