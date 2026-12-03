import { cLikeComments, hashComments, type Ecosystem } from '@tolva/plugin';

/** Two languages as ecosystems declare them: TypeScript, and Python with Dockerfiles. */
export const toyLanguages: Ecosystem[] = [
  { id: 'ts', commentMarkers: [{ ...cLikeComments, extensions: ['ts'] }] },
  {
    id: 'py',
    commentMarkers: [
      { ...hashComments, extensions: ['py'] },
      { ...hashComments, names: ['Dockerfile'] },
    ],
  },
];
