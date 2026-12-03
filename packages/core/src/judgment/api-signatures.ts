import type { ApiParam, ApiSignature } from '@tolva/plugin';

/**
 * How `head` breaks callers of `base`, one line each: more required parameters, an optional one
 * made required, fewer parameters, a lost rest parameter, and parameter or return types written
 * differently. A renamed parameter or a new optional one breaks nothing.
 */
export function signatureChanges(base: ApiSignature, head: ApiSignature): string[] {
  const required = madeRequired(base.params, head.params);
  return [
    ...required,
    ...(required.length === 0 ? requiredCount(base.params, head.params) : []),
    ...fewer(base.params, head.params),
    ...typeChanges(base.params, head.params),
    ...returnChange(base.returns, head.returns),
  ];
}

const isRequired = (param: ApiParam) => !param.optional && !param.rest;
const label = (param: ApiParam) => `\`${param.name || '_'}\``;

function madeRequired(base: readonly ApiParam[], head: readonly ApiParam[]): string[] {
  return head
    .filter((param, index) => {
      const before = base[index];
      return before !== undefined && !isRequired(before) && isRequired(param);
    })
    .map((param) => `parameter ${label(param)} became required`);
}

function requiredCount(base: readonly ApiParam[], head: readonly ApiParam[]): string[] {
  const [from, to] = [base.filter(isRequired).length, head.filter(isRequired).length];
  return to > from ? [`requires ${to} parameters, was ${from}`] : [];
}

function fewer(base: readonly ApiParam[], head: readonly ApiParam[]): string[] {
  const rest = base.find((param) => param.rest);
  if (rest && !head.some((param) => param.rest))
    return [`no longer takes the rest parameter ${label(rest)}`];
  if (head.some((param) => param.rest) || head.length >= base.length) return [];
  return [`takes ${head.length} parameters, was ${base.length}`];
}

function typeChanges(base: readonly ApiParam[], head: readonly ApiParam[]): string[] {
  return head.flatMap((param, index) => {
    const before = base[index]?.type;
    return before !== undefined && param.type !== undefined && before !== param.type
      ? [`parameter ${label(param)}: \`${before}\` → \`${param.type}\``]
      : [];
  });
}

function returnChange(base: string | undefined, head: string | undefined): string[] {
  return base !== undefined && head !== undefined && base !== head
    ? [`returns \`${head}\`, was \`${base}\``]
    : [];
}
