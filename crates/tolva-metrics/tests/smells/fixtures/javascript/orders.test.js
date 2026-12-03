describe('orders', () => {
  it('loads', () => {
    expect(load('a')).toEqual([]);
  });

  it.only('classifies', async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (flaky) return;
    expect(classify({ kind: 'a' })).toBe(1);
  });

  it('runs', () => {
    load('b');
  });

  it.each([1, 2])('handles %s', (n) => {
    expect(n).toBeGreaterThan(0);
  });

  it.todo('retries');
});

describe.skip('legacy', () => {
  test('exports', () => {
    assert.equal(1, 1);
  });
});
