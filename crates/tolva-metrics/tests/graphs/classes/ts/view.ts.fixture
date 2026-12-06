import { Base } from 'ui';

export class View extends Base<string> {
  #count = 1;

  render(): number {
    return this.#count + this.helper();
  }

  helper(): number {
    return 1;
  }

  other(flag: boolean): number {
    return flag ? 1 : 2;
  }
}

export class Panel extends View {}
