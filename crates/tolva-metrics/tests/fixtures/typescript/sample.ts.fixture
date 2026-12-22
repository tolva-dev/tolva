// Sample module for the golden tests.

interface Item {
  name: string;
  price: number;
}

export function total(items: Item[], discount?: number): number {
  let sum = 0;
  for (const item of items) {
    if (item.price > 0 || item.name === 'free') {
      sum += item.price;
    }
  }
  return discount ? sum * (1 - discount) : sum;
}

export class Cart<T extends Item> {
  private readonly items: T[] = [];

  add(item: T): void {
    if (!this.items.includes(item)) {
      this.items.push(item);
    }
  }

  /* Finds the first match. */
  find(predicate: (item: T) => boolean): T | undefined {
    do {
      for (let i = 0; i < this.items.length; i++) {
        if (predicate(this.items[i])) {
          return this.items[i];
        }
      }
    } while (this.items.length === 0);
    return undefined;
  }
}

export const isCheap = (item: Item): boolean => item.price < 10 && item.price > 0;
