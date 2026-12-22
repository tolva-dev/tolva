/** The executable and leading arguments that start a tool; its own arguments follow. */
export interface Launch {
  command: string;
  prefix: string[];
  /** The SHA-256 of the build it starts, when known: part of the cache key of its runs. */
  sha256?: string;
}
