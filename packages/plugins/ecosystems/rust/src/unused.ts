import type { ModuleRules } from '@tolva/plugin';
import { cargoMachete } from './cargo-machete.ts';

/** cargo-machete feeds `unused/dependency` with the crates of each Cargo.toml; it only reads sources. */
export const unusedRules: ModuleRules = {
  module: 'unused',
  providers: [cargoMachete],
  rules: [],
  feeds: ['unused/dependency'],
};
