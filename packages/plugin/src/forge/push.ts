/** Where a push goes and the credential git presents for it, as the forge's resolved identity. */
export interface PushTarget {
  /** The repository's URL, without a credential in it. */
  url: string;
  username: string;
  /** The token. Only the writer's push reads it, into the environment of one git process. */
  password: string;
  /** Push options (`git push -o`) that keep a push from starting CI, where the forge has them. */
  skipCiOptions?: string[];
}
