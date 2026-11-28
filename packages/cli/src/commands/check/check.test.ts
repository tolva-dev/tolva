import { builtinModules } from '@tolva/modules';
import { describe, expect, it } from 'vitest';
import { fakeIo, memoryFs } from '../../io.fixtures.ts';
import { run } from '../../run.ts';
import { checkCommand } from './index.ts';

const workflow = [
  'on: push',
  'jobs:',
  '  test:',
  '    steps:',
  ...Array.from({ length: 6 }, (_, i) => `      - uses: example/action-${i}@v1`),
].join('\n');

const files = { '.github/workflows/ci.yml': workflow };
const commands = [checkCommand(builtinModules, () => memoryFs(files))];

async function check(argv: string[], io = fakeIo()) {
  const code = await run(['check', ...argv], commands as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

describe('quality:check', () => {
  it('renders aspects, indicators, and the first signals as a table', async () => {
    const { code, out } = await check([]);
    expect(code).toBe(0);
    expect(out).toContain('security (normal)');
    expect(out).toMatch(/actions\/unpinned-action\s+6 {2}drawdown 0\/3\s+ok/);
    expect(out).toContain('.github/workflows/ci.yml:5  example/action-0 is pinned to "v1"');
    expect(out).toContain('… 1 more (use --json)');
    expect(out).toMatch(/actions\/missing-permissions\s+1/);
  });

  it('prints the report as a JSON envelope with --format json', async () => {
    const { out } = await check(['--format', 'json']);
    const envelope = JSON.parse(out);
    expect(envelope.schema).toBe('tolva.quality.check/v1');
    expect(envelope.result.aspects[0].indicators[0].signals).toHaveLength(6);
  });

  it('prints SARIF with fingerprints and locations', async () => {
    const sarif = JSON.parse((await check(['--format', 'sarif'])).out);
    const [result] = sarif.runs[0].results;
    expect(sarif.runs[0].tool.driver.rules).toHaveLength(3);
    expect(result).toMatchObject({ ruleId: 'actions/unpinned-action', level: 'warning' });
    expect(result.partialFingerprints.tolva).toHaveLength(16);
    expect(result.locations[0].physicalLocation.region.startLine).toBe(5);
  });

  it('selects rules from positionals', async () => {
    const { out } = await check(['actions/missing-permissions', '--json']);
    const ids = JSON.parse(out).result.aspects[0].indicators.map((i: { id: string }) => i.id);
    expect(ids).toEqual(['actions/missing-permissions']);
  });

  it('exits with 1 when --fail-on matches', async () => {
    expect((await check(['--fail-on', 'any'])).code).toBe(1);
    expect((await check(['--fail-on', 'breach'])).code).toBe(0);
  });

  it.each([
    [['--format', 'xml'], '--format must be one of'],
    [['--fail-on', 'new'], 'needs --diff'],
    [['--fail-on', 'some'], '--fail-on must be one of'],
  ])('rejects %j', async (argv, message) => {
    const { code, err } = await check(argv);
    expect(code).toBe(2);
    expect(err).toContain(message);
  });

  it('honours modules disabled in the repository configuration', async () => {
    const io = fakeIo({ '/work/.tolva/config.yml': 'modules:\n  actions: false\n' });
    const { out } = await check([], io);
    expect(out).toBe('Skipped modules:\n  actions (disabled)');
  });

  it('says so when no module applies', async () => {
    const empty = [checkCommand(builtinModules, () => memoryFs({}))];
    const io = fakeIo();
    await run(['check'], empty as never, io);
    expect(io.out[0]).toBe('Skipped modules:\n  actions (not applicable)');
  });
});
