import { dockerImages } from '@tolva/plugin';

/** The image tolva's own steps run in, which `npx` needs. */
export const nodeImage = dockerImages.node ?? '';
