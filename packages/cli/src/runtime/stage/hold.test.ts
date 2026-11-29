import { describe, expect, it, vi } from 'vitest';
import type { Command } from '../cli/command.ts';
import { improveCommand } from '../../commands/stage/improve/index.ts';
import { landCommand } from '../../commands/stage/land/index.ts';
import { learnCommand } from '../../commands/stage/learn/index.ts';
import { reviseCommand } from '../../commands/stage/revise/index.ts';
import { fakeForge, pullDetails } from '../forge/forge.fixtures.ts';
import { fakeIo } from '../cli/io.fixtures.ts';
import { run } from '../cli/run.ts';

const held = () =>
  fakeForge({
    hold: vi.fn(async () => 42),
    pullRequest: vi.fn(async () => pullDetails({ headSha: 'a'.repeat(40) })),
  });

describe('tolva:hold', () => {
  it('stops land, revise, improve, and learn while an issue holds the repository', async () => {
    const forgeFor = (forge: ReturnType<typeof fakeForge>) => async () => forge;
    const forge = held();
    const commands: [Command, string[]][] = [
      [landCommand(forgeFor(forge)) as Command, ['stage:land', '5']],
      [reviseCommand(forgeFor(forge), () => undefined) as Command, ['stage:revise', '5']],
      [improveCommand([], forgeFor(forge), () => undefined) as Command, ['stage:improve']],
      [learnCommand(forgeFor(forge)) as Command, ['stage:learn']],
    ];
    for (const [command, argv] of commands) {
      const io = fakeIo();
      expect(await run([...argv, '--json'], [command] as never, io)).toBe(3);
      expect(io.out.join('\n')).toContain('held by #42 (tolva:hold)');
    }
    expect(forge.merge).not.toHaveBeenCalled();
    expect(forge.createPullRequest).not.toHaveBeenCalled();
    expect(forge.comment).not.toHaveBeenCalled();
  });
});
