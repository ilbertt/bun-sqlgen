#!/usr/bin/env bun
import { runGitCliff } from 'git-cliff';
import { writeOutput } from '#output.ts';
import { REPO_ROOT } from '#paths.ts';
import { version as currentVersion } from '../../bun-sqlgen/pkg/package.json';

const { stdout } = await runGitCliff(
  { bumpedVersion: true },
  { cwd: REPO_ROOT, stdio: ['ignore', 'pipe', 'ignore'] },
);
const version = String(stdout).trim().replace(/^v/, '');
if (Bun.semver.order(version, currentVersion) <= 0) {
  throw new Error(
    `No release version bump: git-cliff returned ${version}, but package.json is already at ${currentVersion}.`,
  );
}

await writeOutput({ envVar: 'BUMPED_VERSION_FILE', content: version });
