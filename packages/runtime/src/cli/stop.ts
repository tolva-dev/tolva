export function stopSignal() {
  let stopped = false;
  let nudged = false;
  let wake: ((stopping: boolean) => void) | undefined;
  const stop = () => {
    stopped = true;
    wake?.(true);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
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
    wait,
    /** Ends the current wait early, as if its time were up, or the next one when none is running. */
    nudge: () => {
      if (wake) wake(false);
      else nudged = true;
    },
    dispose: () => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
    },
  };
}
