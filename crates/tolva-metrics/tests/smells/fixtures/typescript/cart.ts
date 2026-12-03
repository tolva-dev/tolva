export class Cart {
  private readonly items: number[] = [];

  add(price: number, taxed: boolean, gift?: boolean): void {
    this.items.push(taxed ? price * 1.07 : price);
    this.#audit();
  }

  private forgotten(): number {
    return 42;
  }

  private helper(): number {
    return this.items.length;
  }

  #audit(): void {
    if (this.helper() > 50) eval(script);
  }

  setVisible(visible: boolean): void {}
}

const discount: 15 = 15;

function unusedHelper(): void {}

export function total(cart: Cart, options: { rounded: boolean } = { rounded: true }): number {
  return import(`./rates/${cart}`) ? 0 : 1;
}
