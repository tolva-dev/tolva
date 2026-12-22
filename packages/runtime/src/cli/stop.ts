export function stopSignal() {
  let stopped = false;
  let nudged = false;
  let received: NodeJS.Signals | undefined;
  let wake: ((stopping: boolean) => void) | undefined;
  const stop = () => {
    stopped = true;
    wake?.(true);
  };
  const onSignal = (signal: NodeJS.Signals) => {
    received ??= signal;
    stop();
  };
  process.once('SIGINT', onSignal);
  process.once('SIGTERM', onSignal);
  const wait = (ms: number) =>
    new Promise<boolean>((resolve) => {
      const settle = (stopping: boolean) => {
        wake = undefined;
        clearTimeout(timer);
        resolve(!stopping);
      };
      const timer = setTimeout(() => settle(false), ms);
      wake = settle;
      if (!nudged) return;
      nudged = false;
      settle(false);
    });
  return {
    stopping: () => stopped,
    /** Drains as a signal would, such as before a self-update. */
    stop,
    /** The signal that asked to stop; none when nothing did, or `stop` did. */
    signal: () => received,
    wait,
    /** Ends the current wait early, as if its time were up, or the next one when none is running. */
    nudge: () => {
      if (wake) wake(false);
      else nudged = true;
    },
    dispose: () => {
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
    },
  };
}
