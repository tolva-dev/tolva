/* eslint-disable @typescript-eslint/no-namespace -- a namespace owns the methods it declares */
import type { Item } from './item';

export function total(items: Item[], discount?: number): number {
  const sum = (a: number, b: number) => a + b;
  return items.map((item) => item.price).reduce(sum, 0) - (discount ?? 0);
}

export const format = (amount: number, currency = 'USD', ...flags: string[]): string =>
  `${amount} ${currency} ${flags.join(' ')}`;

function internal(value: Record<string, unknown>) {
  return value;
}

export class Cart {
  constructor(private readonly items: Item[]) {}

  public add(item: Item, { quantity }: { quantity: number }): void {
    this.items.push(...Array.from({ length: quantity }, () => item));
  }

  protected count(): number {
    return this.#secret();
  }

  #secret() {
    return this.items.length;
  }
}

export namespace Prices {
  export function round(value: number, digits: number = 2): number {
    return Number(value.toFixed(digits));
  }
}

function listed(a: unknown, b: unknown) {
  return internal({ a, b });
}

export { listed };
