import { writeFile } from 'node:fs/promises';
import { holdSubject } from './subject.ts';

/** Another process working on a subject: holds it, says so in `ready`, and lets go after `ms`. */
export async function holdFor(key: string, ready: string, ms: number): Promise<void> {
  const release = await holdSubject(key, process.env);
  await writeFile(ready, 'held');
  await new Promise((resolve) => setTimeout(resolve, ms));
  await release();
}
