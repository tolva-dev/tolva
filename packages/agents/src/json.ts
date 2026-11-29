export function extractJson(message: string): unknown {
  const fenced = /```(?:json)?\s*\n([\s\S]*?)\n```/.exec(message)?.[1];
  const candidate = fenced ?? message.slice(message.indexOf('{'), message.lastIndexOf('}') + 1);
  try {
    return JSON.parse(candidate);
  } catch {
    return undefined;
  }
}
