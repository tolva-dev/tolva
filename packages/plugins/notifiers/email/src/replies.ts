import type { Duplex } from 'node:stream';

/** One SMTP reply: its code and the text of each line, without the code. */
interface Reply {
  code: number;
  lines: string[];
}

/** Reads replies off a socket in order; `detach` lets go of it before a TLS upgrade. */
export interface ReplyReader {
  next(): Promise<Reply>;
  detach(): void;
}

/** The error every broken connection becomes, so nothing the server said reaches a log. */
export const connectionLost = 'email: SMTP connection closed, failed, or timed out';

/** A reader of the socket's replies; a multi-line reply ends with a `NNN ` line. */
export function replyReader(socket: Duplex): ReplyReader {
  const state = { buffer: '', lines: [] as string[], replies: [] as Reply[], lost: false };
  const waiters: { resolve(reply: Reply): void; reject(error: Error): void }[] = [];
  const settle = () => {
    while (waiters.length > 0 && (state.replies.length > 0 || state.lost)) {
      const waiter = waiters.shift();
      const reply = state.replies.shift();
      if (reply) waiter?.resolve(reply);
      else waiter?.reject(new Error(connectionLost));
    }
  };
  const onData = (chunk: Buffer) => {
    state.buffer += chunk.toString('utf8');
    const lines = state.buffer.split('\r\n');
    state.buffer = lines.pop() ?? '';
    lines.forEach((line) => collect(state, line));
    settle();
  };
  const onLost = () => {
    state.lost = true;
    settle();
  };
  socket.on('data', onData).on('error', onLost).on('close', onLost).on('end', onLost);
  return {
    next: () => new Promise((resolve, reject) => (waiters.push({ resolve, reject }), settle())),
    detach: () => {
      socket.off('data', onData).off('error', onLost).off('close', onLost).off('end', onLost);
    },
  };
}

function collect(state: { lines: string[]; replies: Reply[] }, line: string): void {
  state.lines.push(line.slice(4));
  if (line[3] === '-') return;
  state.replies.push({ code: Number(line.slice(0, 3)) || 0, lines: state.lines });
  state.lines = [];
}
