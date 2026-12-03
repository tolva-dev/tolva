import { type A } from './b';
export type { a } from './a';
import { type Util, util } from './util';

export const c = (value: A, helper: Util): string => util() + value() + helper();
