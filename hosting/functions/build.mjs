// Bundles the functions (and the app's shared shop rules they reuse from
// ../../src) into lib/index.js. Run by `npm run build`, and automatically
// before `firebase deploy --only functions`.
import { build } from 'esbuild';
const test = process.argv.includes('--test');
await build({
  entryPoints: test ? ['test/ops.test.ts'] : ['src/index.ts'],
  outfile: test ? 'lib/ops.test.js' : 'lib/index.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['firebase-admin', 'firebase-functions'],
  logLevel: 'warning',
});
console.log(test ? 'built tests' : 'built lib/index.js');
