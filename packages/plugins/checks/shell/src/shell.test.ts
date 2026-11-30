import { describe, expect, it } from 'vitest';
import { runCheck, type Signal, type ToolSource } from '@tolva/core';
import { memoryFs, noFacts, toolsOf } from '@tolva/core/testing';
import { recordedScripts, shellcheckOutput } from './shellcheck.fixtures.ts';
import { applied, parseShellcheckJson, shell, shellcheckFinding } from './index.ts';

const shellFacts = { ...noFacts, languages: ['shell'] };

async function signalsOf(tools: ToolSource, files = recordedScripts) {
  const report = await runCheck({
    modules: [shell],
    fs: memoryFs(files),
    facts: shellFacts,
    tools,
  });
  return report.aspects.flatMap((a) => a.indicators.flatMap((i) => i.signals));
}

const recorded = toolsOf({ shellcheck: shellcheckOutput });

async function fix(signal: Signal | undefined, files: Record<string, string> = recordedScripts) {
  if (!signal) throw new Error('no signal');
  return shellcheckFinding.fix?.(signal, { fs: memoryFs(files), facts: noFacts });
}

describe('shell module', () => {
  it('reports recorded findings with severities, deterministic where shellcheck has a fix', async () => {
    const signals = await signalsOf(recorded);
    expect(
      signals.map((s) => [s.location?.startLine, s.value.code, s.severity, s.fixable]),
    ).toEqual([
      [3, 'SC2164', 'medium', 'deterministic'],
      [3, 'SC2086', 'low', 'deterministic'],
      [4, 'SC2035', 'low', 'agent'],
      [4, 'SC2045', 'high', 'agent'],
      [5, 'SC2086', 'low', 'deterministic'],
      [7, 'SC2086', 'low', 'deterministic'],
      [7, 'SC3014', 'medium', 'agent'],
    ]);
  });

  it('applies shellcheck’s fix to the line it saw', async () => {
    const signals = await signalsOf(recorded);
    const quoted = (recordedScripts['scripts/deploy.sh'] ?? '').replace('cd $dir', 'cd "$dir"');
    expect(await fix(signals[1])).toEqual([{ path: 'scripts/deploy.sh', content: quoted }]);
  });

  it('does not fix a line that changed since shellcheck read it', async () => {
    const [first] = await signalsOf(recorded);
    const changed = { 'scripts/deploy.sh': 'cd $dir || exit\n' };
    expect(await fix(first, changed)).toEqual([]);
  });

  it('leaves lines with tabs to an agent', async () => {
    const tabbed = {
      'scripts/deploy.sh': (recordedScripts['scripts/deploy.sh'] ?? '').replace('  echo', '\techo'),
    };
    const signals = await signalsOf(recorded, tabbed);
    expect(signals.find((s) => s.location?.startLine === 5)?.fixable).toBe('agent');
  });

  it('is skipped with the reason when shellcheck is missing', async () => {
    const report = await runCheck({
      modules: [shell],
      fs: memoryFs({}),
      facts: shellFacts,
      tools: toolsOf({}),
    });
    expect(report.modules[0]?.reason).toBe('shellcheck 0.11.0 is not installed');
  });

  it('does not apply to a repository without shell scripts', async () => {
    const report = await runCheck({ modules: [shell], fs: memoryFs({}), facts: noFacts });
    expect(report.modules).toEqual([{ id: 'shell', status: 'skipped', reason: 'not applicable' }]);
  });
});

describe('parseShellcheckJson', () => {
  it('reads an output without comments', () => {
    expect(parseShellcheckJson('{"comments":[]}')).toEqual([]);
  });
});

describe('applied', () => {
  it.each([
    ['cd $dir', [{ column: 8, endColumn: 8, replacement: ' || exit' }], 'cd $dir || exit'],
    [
      'echo $f',
      [
        { column: 6, endColumn: 6, replacement: '"' },
        { column: 8, endColumn: 8, replacement: '"' },
      ],
      'echo "$f"',
    ],
    ['[ $a == b ]', [{ column: 6, endColumn: 8, replacement: '=' }], '[ $a = b ]'],
  ])('edits %s', (line, replacements, expected) => {
    expect(applied(line, replacements)).toBe(expected);
  });
});
