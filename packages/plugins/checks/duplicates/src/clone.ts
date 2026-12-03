/** One side of a duplicated block; `path` is relative to the repository root. */
export interface BlockSide {
  path: string;
  startLine: number;
  endLine: number;
}

/** A block of code found in two places. */
export interface Clone {
  format: string;
  lines: number;
  tokens: number;
  first: BlockSide;
  second: BlockSide;
  /** The duplicated code, which identifies the clone across commits whatever its lines. */
  fragment: string;
}

/** The floor the providers scan at; `minTokens` and `minLines` module options filter above it. */
export const scanFloor = { minTokens: 25, minLines: 3 };
