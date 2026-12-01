import type { Provider } from '@tolva/plugin';

export interface Stage {
  image: string;
  alias: string | undefined;
  line: number;
  users: string[];
}

export interface Dockerfile {
  path: string;
  stages: Stage[];
}

/** Dockerfiles by name: `Dockerfile`, `api.Dockerfile`, `Dockerfile.worker`. */
export const dockerfilePattern = '**/{Dockerfile,*.Dockerfile,Dockerfile.*}';

export const dockerfiles: Provider<Dockerfile[]> = {
  id: 'dockerfiles',
  async run({ fs }) {
    const paths = await fs.glob(dockerfilePattern);
    const texts = await Promise.all(paths.map((path) => fs.read(path)));
    return paths.map((path, index) => ({ path, stages: stagesOf(texts[index] ?? '') }));
  },
};

function stagesOf(text: string): Stage[] {
  return text.split('\n').reduce<Stage[]>((stages, raw, index) => {
    const [instruction = '', ...args] = raw.trim().split(/\s+/);
    const keyword = instruction.toUpperCase();
    if (keyword === 'FROM') {
      const [image = '', as, alias] = args.filter((arg) => !arg.startsWith('--'));
      const named = as?.toUpperCase() === 'AS' ? alias : undefined;
      return [...stages, { image, alias: named, line: index + 1, users: [] }];
    }
    const current = stages.at(-1);
    if (keyword === 'USER' && current) current.users.push(args[0] ?? '');
    return stages;
  }, []);
}
