import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { goWorkspace } from './workspace.ts';

describe('goWorkspace', () => {
  it('reads the used modules with what they require', async () => {
    const fs = memoryFs({
      'go.work': 'go 1.23\n\nuse (\n\t./api\n\t./cmd/tool // the CLI\n)\nuse ./missing\n',
      'api/go.mod': 'module example.com/api\n\nrequire golang.org/x/text v0.3.0\n',
      'cmd/tool/go.mod': [
        'module example.com/tool',
        'require (',
        '\texample.com/api v0.0.0',
        '\tgithub.com/spf13/cobra v1.8.0 // indirect',
        ')',
      ].join('\n'),
    });
    expect(await goWorkspace(fs)).toEqual([
      { name: 'example.com/api', path: 'api', dependsOn: ['golang.org/x/text'] },
      {
        name: 'example.com/tool',
        path: 'cmd/tool',
        dependsOn: ['example.com/api', 'github.com/spf13/cobra'],
      },
    ]);
  });

  it.each([
    { files: {} },
    { files: { 'go.work': 'use .\n', 'go.mod': 'module example.com/root\n' } },
    { files: { 'go.work': 'use (\n' } },
  ])('finds no members in $files', async ({ files }) => {
    expect(await goWorkspace(memoryFs(files))).toEqual([]);
  });
});
