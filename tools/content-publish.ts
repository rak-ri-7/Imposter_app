// @ts-nocheck: a Node script (run with tsx), outside the app's type setup
// tools/content-publish.ts — publishes the online question bank.
//
//   npm run content:publish        check content/*.json and write the packs
//   npm run content:deploy         …then upload them (firebase deploy)
//
// Reads content/<pack>.json (quiz, mtf, timer, imposter, bomb), runs the
// same checks the app runs, and writes hosting/public/content/:
//   <pack>-<version>.json  one file per published version (never changed)
//   manifest.json          which version of each pack is current
// A pack only gets a new version when its content actually changed.
// Stops without writing anything if any item fails a check.
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'fs';
import { join } from 'path';
import { CHECKS, PACK_NAMES, packSize, type PackName } from '../src/shared/content/packs';

const ROOT = join(__dirname, '..');
const SRC = join(ROOT, 'content');
const OUT = join(ROOT, 'hosting', 'public', 'content');
const KEEP_OLD = 3; // older versions kept online so phones mid-download still find them

type Manifest = { schema: 1; packs: Partial<Record<PackName, { version: string; file: string; hash: string; items: number }>> };

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\..+/, '').replace('T', '-');

mkdirSync(OUT, { recursive: true });
const manifestPath = join(OUT, 'manifest.json');
const manifest: Manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { schema: 1, packs: {} };

let failed = false;
const plans: { name: PackName; json: string; hash: string; items: number }[] = [];
for (const name of PACK_NAMES) {
    const file = join(SRC, `${name}.json`);
    if (!existsSync(file)) {
        console.log(`· ${name}: no content/${name}.json, skipped`);
        continue;
    }
    let raw: unknown;
    try {
        raw = JSON.parse(readFileSync(file, 'utf8'));
    } catch (e) {
        console.log(`✗ ${name}: content/${name}.json is not valid JSON (${(e as Error).message})`);
        failed = true;
        continue;
    }
    const { pack, problems } = CHECKS[name](raw);
    if (problems.length) {
        failed = true;
        console.log(`✗ ${name}: ${problems.length} problem(s)`);
        for (const p of problems) console.log(`    - ${p}`);
        continue;
    }
    const json = JSON.stringify(pack);
    plans.push({ name, json, hash: createHash('sha1').update(json).digest('hex').slice(0, 12), items: packSize(name, pack) });
}

if (failed) {
    console.log('\nNothing published. Fix the problems above and run it again.');
    process.exit(1);
}

let changed = 0;
for (const { name, json, hash, items } of plans) {
    if (manifest.packs[name]?.hash === hash) {
        console.log(`= ${name}: unchanged (${items} items, version ${manifest.packs[name]!.version})`);
        continue;
    }
    const version = stamp();
    const fileName = `${name}-${version}.json`;
    writeFileSync(join(OUT, fileName), json);
    manifest.packs[name] = { version, file: fileName, hash, items };
    changed++;
    console.log(`✓ ${name}: ${items} items → ${fileName}`);
    // tidy: keep the newest few versions of this pack
    const old = readdirSync(OUT).filter((f) => f.startsWith(`${name}-`) && f.endsWith('.json')).sort().reverse().slice(KEEP_OLD + 1);
    for (const f of old) unlinkSync(join(OUT, f));
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(changed ? `\n${changed} pack(s) updated. Upload with: cd hosting && firebase deploy --only hosting` : '\nNothing changed.');
