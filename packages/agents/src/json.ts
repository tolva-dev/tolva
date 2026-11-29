const fence = '```';

export function extractJson(message: string): unknown {
  return (
    parse(fenced(message)) ??
    parse(message.slice(message.indexOf('{'), message.lastIndexOf('}') + 1))
  );
}

function fenced(message: string): string | undefined {
  const open = message.indexOf(fence);
  if (open === -1) return undefined;
  const bodyStart = message.indexOf('\n', open);
  if (bodyStart === -1) return undefined;
  const close = message.indexOf(`\n${fence}`, bodyStart);
  return close === -1 ? undefined : message.slice(bodyStart + 1, close);
}

function parse(candidate: string | undefined): unknown {
  if (candidate === undefined) return undefined;
  try {
    return JSON.parse(candidate);
  } catch {
    return undefined;
  }
}
