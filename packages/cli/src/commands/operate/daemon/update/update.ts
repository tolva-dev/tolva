/** A newer build of the daemon's own code: what it runs now, what it moves to, and how. */
export interface Update {
  /** The commit or version running now. */
  from: string;
  to: string;
  /** Moves the code on disk to `to` and rebuilds it; on a failure it leaves `from` in place. */
  apply(): Promise<void>;
}

/** Looks for an update; a string says why there is none to take (a dirty checkout, say). */
export type FindUpdate = () => Promise<Update | string | undefined>;
