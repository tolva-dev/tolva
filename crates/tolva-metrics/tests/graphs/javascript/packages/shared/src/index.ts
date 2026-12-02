export async function shared(): Promise<unknown> {
  return import('../../../src/util/index.ts');
}
