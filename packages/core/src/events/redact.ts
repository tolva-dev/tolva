const secretLike = /token|secret|key|password/i;
const masked = '***';

/** Command arguments with the values of secret-like options (`--token x`, `--api-key=x`) masked. */
export function redactArgs(args: readonly string[]): string[] {
  return args.map((arg, index) => {
    const [flag, value] = splitOption(arg);
    if (value !== undefined) return secretLike.test(flag) ? `${flag}=${masked}` : arg;
    const previous = args[index - 1];
    return previous !== undefined && takesValue(previous) && !arg.startsWith('-') ? masked : arg;
  });
}

/**
 * Output with the values of the environment's secret-like variables masked, longest first, so a
 * command that prints a credential it found does not keep it in a recording. Values shorter than
 * eight characters are left alone: they would mask ordinary words.
 */
export function redactOutput(text: string, env: Record<string, string | undefined>): string {
  return secretValues(env).reduce((out, value) => out.split(value).join(masked), text);
}

function secretValues(env: Record<string, string | undefined>): string[] {
  return Object.entries(env)
    .flatMap(([name, value]) =>
      secretLike.test(name) && value && value.length >= 8 ? [value] : [],
    )
    .toSorted((a, b) => b.length - a.length);
}

function splitOption(arg: string): [string, string | undefined] {
  const at = arg.indexOf('=');
  return arg.startsWith('-') && at > 0 ? [arg.slice(0, at), arg.slice(at + 1)] : [arg, undefined];
}

function takesValue(arg: string): boolean {
  return arg.startsWith('-') && !arg.includes('=') && secretLike.test(arg);
}
