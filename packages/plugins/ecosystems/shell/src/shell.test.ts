import { describe, expect, it } from 'vitest';
import { shellShebang } from './index.ts';

describe('shellShebang', () => {
  it.each([
    ['#!/bin/sh', true],
    ['#!/bin/bash -eu', true],
    ['#!/usr/bin/env bash', true],
    ['#! /usr/bin/env zsh', true],
    ['#!/bin/dash', true],
    ['#!/usr/bin/ksh', true],
    ['#!/usr/bin/env python3', false],
    ['#!/usr/bin/env node', false],
    ['#!/usr/bin/fish', false],
    ['#!/usr/bin/env -S deno run', false],
    ['# a comment about bash', false],
    ['echo hi', false],
  ])('%s is a shell shebang: %s', (line, expected) => {
    expect(shellShebang.test(line)).toBe(expected);
  });
});
