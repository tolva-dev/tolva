import type { Plugin } from '@tolva/core';
import bench from '@tolva/plugin-reports-bench';
import cobertura from '@tolva/plugin-reports-cobertura';
import cyclonedx from '@tolva/plugin-reports-cyclonedx';
import junit from '@tolva/plugin-reports-junit';
import lcov from '@tolva/plugin-reports-lcov';
import sarif from '@tolva/plugin-reports-sarif';

/** The report formats of the CI contract artifacts, one plugin each. */
export const reportPlugins: Plugin[] = [lcov, cobertura, junit, sarif, cyclonedx, bench];
