import { recordedTools, zipOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { escaped, type ModuleInfo } from './proxy.ts';
import { goModUpdates } from './updates.ts';

/** `GET https://proxy.golang.org/golang.org/x/mod/@v/v0.20.0.info`, recorded 2026-11-30. */
const modInfo: ModuleInfo = {
  Version: 'v0.20.0',
  Time: '2024-07-30T14:22:55Z',
  Origin: {
    VCS: 'git',
    URL: 'https://go.googlesource.com/mod',
    Hash: 'bc151c4e8ccc31931553c47d43e41c0efc246096',
    Ref: 'refs/tags/v0.20.0',
  },
};
const base = 'https://proxy.golang.org/golang.org/x/mod/@v';
const update = {
  ecosystem: 'gomod',
  name: 'golang.org/x/mod',
  from: 'v0.19.0',
  to: 'v0.20.0',
  path: 'go.mod',
};
const moduleZip = (version: string, source: string) =>
  zipOf({
    [`golang.org/x/mod@${version}/semver/semver.go`]: source,
    [`golang.org/x/mod@${version}/LICENSE`]: 'BSD',
  });

describe('goModUpdates', () => {
  it('reads required versions in go.mod, skipping replacements and directives', () => {
    const file = {
      path: 'tools/go.mod',
      removed: [
        '\tgolang.org/x/mod v0.19.0',
        'require github.com/Azure/go-autorest v14.2.0+incompatible',
        'go 1.22',
        'a/b v1.0.0 => c/d v1.0.0',
      ],
      added: [
        '\tgolang.org/x/mod v0.20.0 // indirect',
        'require github.com/Azure/go-autorest v14.2.1+incompatible',
        'go 1.23',
        'a/b v1.0.0 => c/d v1.1.0',
      ],
    };
    expect(goModUpdates.read(file).map(({ name, from, to }) => [name, from, to])).toEqual([
      ['golang.org/x/mod', 'v0.19.0', 'v0.20.0'],
      ['github.com/Azure/go-autorest', 'v14.2.0+incompatible', 'v14.2.1+incompatible'],
    ]);
    expect(goModUpdates.references('golang.org/x/mod')).toEqual([
      '"golang.org/x/mod"',
      '"golang.org/x/mod/',
    ]);
  });

  it('escapes upper-case letters as the proxy protocol does', () => {
    expect(escaped('github.com/Azure/go-autorest')).toBe('github.com/!azure/go-autorest');
  });

  it('diffs the module zips and notes when and where the new version was published', async () => {
    const tools = recordedTools({
      [`${base}/v0.20.0.info`]: modInfo,
      [`${base}/v0.19.0.zip`]: moduleZip('v0.19.0', 'package semver\n'),
      [`${base}/v0.20.0.zip`]: moduleZip('v0.20.0', 'package semver\n\nfunc New() {}\n'),
    });
    const facts = await goModUpdates.upstream(update, tools);
    expect(facts.notes).toEqual([
      'published 2024-07-30T14:22:55Z',
      'source: https://go.googlesource.com/mod at bc151c4e8ccc31931553c47d43e41c0efc246096',
    ]);
    expect(facts.diff).toBe(
      'diff --git a/semver/semver.go b/semver/semver.go\n--- a/semver/semver.go\n+++ b/semver/semver.go\n@@ -1,1 +1,3 @@\n package semver\n+\n+func New() {}',
    );
  });

  it('says the lookups failed', async () => {
    const facts = await goModUpdates.upstream(update, recordedTools({}));
    expect(facts.notes).toEqual(['module proxy info lookup failed']);
    expect(facts.diff).toBe(`module download failed: GET ${base}/v0.19.0.zip: 404`);
  });
});
