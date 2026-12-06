/**
 * `fn` remembered per pair of arguments by identity, for derived data many rules read from the
 * same provider output, such as the product files of one measurement.
 */
export function memoizeWeak<A extends object, B extends object, R>(
  fn: (a: A, b: B) => R,
): (a: A, b: B) => R {
  const cache = new WeakMap<A, WeakMap<B, R>>();
  return (a, b) => {
    const byB = cache.get(a) ?? new WeakMap<B, R>();
    cache.set(a, byB);
    if (!byB.has(b)) byB.set(b, fn(a, b));
    return byB.get(b) as R;
  };
}
