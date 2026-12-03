export async function poll<R>(
  task: () => Promise<R>,
  settings: { tries: number; waitMs: number },
): Promise<R> {
  let failure: unknown;
  for (let round = 1; round <= settings.tries; round += 1) {
    try {
      return await task();
    } catch (problem) {
      failure = problem;
      await new Promise((done) => setTimeout(done, settings.waitMs * round));
    }
  }
  throw new Error(`no result after ${settings.tries} tries: ${String(failure)}`);
}
