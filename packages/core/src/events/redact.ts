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

function splitOption(arg: string): [string, string | undefined] {
  const at = arg.indexOf('=');
  return arg.startsWith('-') && at > 0 ? [arg.slice(0, at), arg.slice(at + 1)] : [arg, undefined];
}

function takesValue(arg: string): boolean {
  return arg.startsWith('-') && !arg.includes('=') && secretLike.test(arg);
}
