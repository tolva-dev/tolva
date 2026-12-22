import { bundleCommand } from '../ci/bundle.ts';

await bundleCommand('src/main.ts', 'dist/tolva.js');
