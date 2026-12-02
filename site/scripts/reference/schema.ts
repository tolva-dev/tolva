import type { ZodType } from 'zod';

/** One configuration key: its dotted path, value type, default, and description. */
export interface KeyRow {
  key: string;
  type: string;
  required: boolean;
  default: string | undefined;
  description: string | undefined;
}

interface Def {
  type: string;
  innerType?: ZodType;
  in?: ZodType;
  shape?: Record<string, ZodType>;
  element?: ZodType;
  keyType?: ZodType;
  valueType?: ZodType;
  options?: ZodType[];
  entries?: Record<string, string>;
  values?: unknown[];
  defaultValue?: unknown;
}

const wrappers = new Set(['optional', 'nullable', 'default', 'prefault', 'readonly']);

/** Every key of an object schema, depth first, with nested objects, records, and arrays expanded. */
export function keyRows(schema: ZodType, prefix = ''): KeyRow[] {
  const shape = defOf(unwrap(schema)).shape ?? {};
  return Object.entries(shape).flatMap(([name, value]) => [
    rowOf(`${prefix}${name}`, value),
    ...childRows(`${prefix}${name}`, unwrap(value)),
  ]);
}

/** The value type as a short TypeScript-like expression. */
export function typeOf(schema: ZodType): string {
  const def = defOf(unwrap(schema));
  const nullable = chain(schema).some((link) => defOf(link).type === 'nullable');
  const type = baseType(def);
  return nullable ? `${type} | null` : type;
}

function rowOf(key: string, schema: ZodType): KeyRow {
  const links = chain(schema);
  return {
    key,
    type: typeOf(schema),
    required: !links.some((link) => ['optional', 'default'].includes(defOf(link).type)),
    default: links.map(defaultOf).find((value) => value !== undefined),
    description: links.map((link) => link.description).find(Boolean),
  };
}

function childRows(key: string, schema: ZodType): KeyRow[] {
  const def = defOf(schema);
  if (def.type === 'object') return keyRows(schema, `${key}.`);
  if (def.type === 'record' && def.valueType)
    return nested(`${key}.<${keyName(def)}>`, def.valueType);
  if (def.type === 'array' && def.element) return objectRows(`${key}[]`, def.element);
  return [];
}

/** A map's value as a row of its own when it has keys or a description; scalars add nothing. */
function nested(key: string, schema: ZodType): KeyRow[] {
  const children = childRows(key, unwrap(schema));
  const row = { ...rowOf(key, schema), required: false };
  return children.length > 0 || row.description ? [row, ...children] : [];
}

function objectRows(key: string, schema: ZodType): KeyRow[] {
  return defOf(unwrap(schema)).type === 'object' ? keyRows(schema, `${key}.`) : [];
}

function baseType(def: Def): string {
  const types: Record<string, () => string> = {
    object: () => 'object',
    array: () => `${grouped(def.element)}[]`,
    record: () => `map of ${typeOf(def.valueType as ZodType)}${keyedBy(def)}`,
    union: () => [...new Set((def.options ?? []).map(memberType))].join(' | '),
    enum: () =>
      Object.values(def.entries ?? {})
        .map(quoted)
        .join(' | '),
    literal: () => (def.values ?? []).map(quoted).join(' | '),
    pipe: () => typeOf(def.in as ZodType),
    unknown: () => 'any',
  };
  return types[def.type]?.() ?? def.type;
}

/** A union member; an object shows its keys so the members tell apart. */
function memberType(schema: ZodType): string {
  const shape = defOf(unwrap(schema)).shape;
  return shape ? `{ ${Object.keys(shape).join(', ')} }` : typeOf(schema);
}

function grouped(schema: ZodType | undefined): string {
  const type = schema ? typeOf(schema) : 'unknown';
  return type.includes(' ') ? `(${type})` : type;
}

function keyedBy(def: Def): string {
  return def.keyType && defOf(def.keyType).type === 'enum' ? ` by ${typeOf(def.keyType)}` : '';
}

function keyName(def: Def): string {
  return def.keyType && defOf(def.keyType).type === 'enum' ? 'kind' : 'name';
}

function defaultOf(schema: ZodType): string | undefined {
  const def = defOf(schema);
  return def.type === 'default' ? JSON.stringify(def.defaultValue) : undefined;
}

function quoted(value: unknown): string {
  return typeof value === 'string' ? `'${value}'` : String(value);
}

function unwrap(schema: ZodType): ZodType {
  return chain(schema).at(-1) ?? schema;
}

function chain(schema: ZodType): ZodType[] {
  const def = defOf(schema);
  return wrappers.has(def.type) && def.innerType ? [schema, ...chain(def.innerType)] : [schema];
}

function defOf(schema: ZodType): Def {
  return (schema as unknown as { _zod: { def: Def } })._zod.def;
}
