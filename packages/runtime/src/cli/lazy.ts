import type { Command } from './command.ts';

/** What is known of a command before its module loads. */
export type CommandSpec = Omit<Command, 'run' | 'render'>;

/** A command that imports its module the first time it runs. */
export interface LazyCommand extends Command {
  load(): Promise<Command>;
}

/**
 * A command whose module is imported only when it runs, so help and every other command start
 * without loading it. `render` follows `run`, so the module is loaded by then.
 */
export function lazyCommand(spec: CommandSpec, load: () => Promise<Command>): LazyCommand {
  let loaded: Command | undefined;
  const ready = async () => (loaded ??= await load());
  return {
    ...spec,
    load: ready,
    run: async (context) => (await ready()).run(context),
    render: (result) => {
      if (!loaded) throw new Error(`${spec.name} rendered before it ran`);
      return loaded.render(result);
    },
  };
}
