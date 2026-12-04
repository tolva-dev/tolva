import { enableCompileCache } from 'node:module';

// Before any other module loads, so V8 reuses their compiled code on the next start.
enableCompileCache();
await (await import('./start.ts')).start();
