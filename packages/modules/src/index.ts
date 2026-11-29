import type { Module } from '@tolva/core';
import { actions } from './actions/index.ts';
import { ci } from './ci/index.ts';
import { coverage } from './coverage/index.ts';
import { repository } from './repository/index.ts';

export { actions, ci, coverage, repository };

export const builtinModules: Module[] = [repository, actions, ci, coverage];
