import type { CommandContext } from '../../../runtime/cli/command.ts';
import { registryLookupsOff } from '../../../runtime/tools/local.ts';
import { releaseBudgetMs, releaseCacheDir } from '../../../runtime/tools/releases.ts';
import type { Check } from './index.ts';

/** Whether `deps/libyear` may ask package registries for release dates, and within what bounds. */
export function checkRegistryLookups(context: CommandContext): Check {
  const off = registryLookupsOff(context);
  if (off)
    return { id: 'registries', status: 'ok', detail: `${off}; deps/libyear is not measured` };
  const seconds = context.config.owner?.tools?.registryBudgetSeconds ?? releaseBudgetMs / 1000;
  const dir = releaseCacheDir(context.env, context.home);
  return {
    id: 'registries',
    status: 'ok',
    detail: `release dates for deps/libyear from package registries, at most ${seconds}s per run, cached a day in ${dir}; tools.registryLookups: false keeps tolva offline`,
  };
}
