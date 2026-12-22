import { join } from 'node:path';

/** What a user service runs: the program and its arguments, where, and with which environment. */
export interface ServiceSpec {
  program: string;
  args: string[];
  cwd: string;
  /** Variables written into the unit: the PATH and tolva's own locations, never a secret. */
  env: Record<string, string>;
  /** The owner's file of secrets (`KEY=value` lines) the service reads at start; tolva never writes it. */
  envFile: string;
  home: string;
}

/** Variables a unit may carry: the search path and where tolva keeps its files. Tokens never are. */
const unitVariables = [
  'PATH',
  'XDG_CONFIG_HOME',
  'XDG_CACHE_HOME',
  'XDG_STATE_HOME',
  'TOLVA_CONFIG',
  'TOLVA_TMP',
  'TOLVA_DAEMON_STATUS',
] as const;

/** The options of this invocation that the service passes on; the others belong to the install. */
const passedOptions = ['loops', 'jobs', 'interval', 'poll', 'health', 'webhook'] as const;

export interface SpecSources {
  env: Record<string, string | undefined>;
  home: string;
  cwd: string;
  values: Record<string, unknown>;
  /** How this process was started: the Node.js binary, its flags, and the script. */
  execPath: string;
  execArgv: readonly string[];
  script: string;
}

/** Pure: the service that runs this daemon invocation again, under a supervisor. */
export function serviceSpec(sources: SpecSources): ServiceSpec {
  const { env, values } = sources;
  const options = passedOptions.flatMap((name) => optionArgs(name, values[name]));
  const update = values['self-update'] === true ? ['--self-update'] : [];
  const config = env.XDG_CONFIG_HOME ?? join(sources.home, '.config');
  return {
    program: sources.execPath,
    args: [...sources.execArgv, sources.script, 'operate:daemon', ...options, ...update],
    cwd: sources.cwd,
    env: Object.fromEntries(unitVariables.flatMap((name) => variable(name, env[name]))),
    envFile:
      typeof values['env-file'] === 'string' ? values['env-file'] : join(config, 'tolva', 'env'),
    home: sources.home,
  };
}

function optionArgs(name: string, value: unknown): string[] {
  return typeof value === 'string' ? [`--${name}`, value] : [];
}

function variable(name: string, value: string | undefined): [string, string][] {
  return value === undefined || value === '' ? [] : [[name, value]];
}
