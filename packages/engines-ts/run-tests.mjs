// Runs every test-*.mjs in this folder, so adding a domain never means editing CI.
// Engine modules are TypeScript files that Node runs directly by stripping the types.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const [major, minor] = process.versions.node.split('.').map(Number);
// Node 22.6 to 22.17 need a flag for type stripping; 22.18 and newer do not.
const needsFlag = major === 22 && minor < 18;
if (major < 22 || (major === 22 && minor < 6)) {
  console.error(`Node ${process.versions.node} is too old: engine tests need Node 22.6 or newer.`);
  process.exit(1);
}

const files = readdirSync(here).filter((f) => /^test-.*\.mjs$/.test(f)).sort();
let failed = 0;
for (const file of files) {
  const args = [...(needsFlag ? ['--experimental-strip-types'] : []), fileURLToPath(new URL(file, import.meta.url))];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, NODE_NO_WARNINGS: '1' } });
  const ok = result.status === 0;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${file}${result.stdout.trim() ? ` - ${result.stdout.trim().split('\n').pop()}` : ''}`);
  if (!ok) {
    failed += 1;
    console.log(result.stdout + result.stderr);
  }
}
console.log(`${files.length - failed}/${files.length} engine test files passed`);
process.exit(failed ? 1 : 0);
