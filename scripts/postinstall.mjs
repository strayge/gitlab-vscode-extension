import path from 'node:path';
import { root, run } from './utils/run_utils.mjs';

/**
 * Call npm ci/install in every subfolder with a package.json.
 * In CI, we use `npm ci`. Locally we use `npm i` for speed.
 */
async function main() {
  const files = ['webviews/vue3', 'webviews/vue2', 'scripts/commit-lint'];

  for (let i = 0; i < files.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await run('npm', [process.env.npm_command], { cwd: path.join(root, files[i]) });
  }
}

main();
