import { commands } from './registry.ts';

/**
 * Every CI command with its module loaded when the test file is imported: a test that runs one
 * through the lazy registry would otherwise spend its own timeout importing it.
 */
await Promise.all(commands.map((command) => command.load()));

export { commands };
