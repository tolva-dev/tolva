/** The first job named after each failing check, in the order given (newest first). */
export function jobsOfChecks<T extends { name: string }>(
  jobs: readonly T[],
  checks: readonly string[],
): T[] {
  return jobs.filter(
    (job, index) =>
      checks.includes(job.name) && jobs.findIndex((each) => each.name === job.name) === index,
  );
}
