export class CliError extends Error {
  override name = 'CliError';
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
