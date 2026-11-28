export interface FileSystem {
  read(path: string): Promise<string | undefined>;
  glob(pattern: string): Promise<string[]>;
}
