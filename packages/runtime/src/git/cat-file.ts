import { spawn } from 'node:child_process';

/** Reads `<revision>:<path>` objects as raw bytes. */
export type ObjectReader = (spec: string) => Promise<Buffer>;

interface Request {
  resolve(content: Buffer): void;
  reject(error: Error): void;
}

const idleMs = 1000;

/**
 * One `git cat-file --batch` for every read at `root`, instead of a `git show` per object: requests
 * are answered in order by a single process, which ends after a second without any. With `nul`
 * (`-z`, git 2.41 and later) requests end in NUL, so a path may contain a newline; without it the
 * caller must not ask for such a path, which would read as two requests.
 */
export function batchObjectReader(root: string, nul: boolean): ObjectReader {
  let batch: Batch | undefined;
  let idle: NodeJS.Timeout | undefined;
  const stop = () => {
    batch?.end();
    batch = undefined;
  };
  const forget = (exited: Batch) => {
    if (batch === exited) batch = undefined;
  };
  const settled = () => (idle = setTimeout(stop, idleMs).unref());
  return (spec) => {
    clearTimeout(idle);
    const current: Batch = batch ?? startBatch(root, nul, settled, () => forget(current));
    batch = current;
    return current.read(spec);
  };
}

/** The child and its pipes, which keep the process alive only while a read waits. */
interface Handle {
  ref(): void;
  unref(): void;
}

interface Batch {
  read: ObjectReader;
  end(): void;
}

function startBatch(root: string, nul: boolean, settled: () => void, exited: () => void): Batch {
  const args = ['cat-file', '--batch', ...(nul ? ['-z'] : [])];
  const child = spawn('git', args, {
    cwd: root,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  const queue: Request[] = [];
  const parser = responseParser(queue);
  const handles = [child, child.stdin, child.stdout] as unknown as Handle[];
  const hold = (held: boolean) =>
    handles.forEach((handle) => (held ? handle.ref() : handle.unref()));
  child.stdout.on('data', (chunk: Buffer) => {
    parser(chunk);
    if (queue.length > 0) return;
    hold(false);
    settled();
  });
  const fail = (error: Error) => {
    exited();
    queue.splice(0).forEach((request) => request.reject(error));
  };
  child.on('error', fail);
  child.on('close', () => fail(new Error('git cat-file --batch exited')));
  child.stdin.on('error', () => undefined);
  return {
    read: (spec) =>
      new Promise((resolve, reject) => {
        queue.push({ resolve, reject });
        hold(true);
        child.stdin.write(`${spec}${nul ? '\0' : '\n'}`);
      }),
    end: () => child.stdin.end(),
  };
}

/** Feeds stdout chunks in; each `<oid> <type> <size>` header, content, and newline answers a request. */
function responseParser(queue: Request[]): (chunk: Buffer) => void {
  let chunks: Buffer[] = [];
  let length = 0;
  let size: number | undefined;
  const take = () => {
    const all = Buffer.concat(chunks, length);
    chunks = [];
    length = 0;
    return all;
  };
  const keep = (rest: Buffer) => {
    if (rest.length === 0) return;
    chunks.push(rest);
    length += rest.length;
  };
  const step = (): boolean => {
    if (size === undefined) {
      const buffered = take();
      const end = buffered.indexOf(0x0a);
      keep(end < 0 ? buffered : buffered.subarray(end + 1));
      if (end < 0) return false;
      size = header(buffered.subarray(0, end).toString('utf8'), queue);
      return true;
    }
    if (length < size + 1) return false;
    const buffered = take();
    queue.shift()?.resolve(buffered.subarray(0, size));
    keep(buffered.subarray(size + 1));
    size = undefined;
    return true;
  };
  return (chunk) => {
    keep(chunk);
    let more = true;
    while (more) more = step();
  };
}

/** The content size a header announces; a missing object rejects its request instead. */
function header(line: string, queue: Request[]): number | undefined {
  const size = /^[0-9a-f]+ \w+ (\d+)$/.exec(line)?.[1];
  if (size === undefined) queue.shift()?.reject(new Error(`git cat-file: ${line}`));
  return size === undefined ? undefined : Number(size);
}
