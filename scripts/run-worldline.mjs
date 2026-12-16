import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const outdir = mkdtempSync(join(tmpdir(), 'worldline-cli-'));
const outfile = join(outdir, 'cli.mjs');

await build({
  entryPoints: [join(here, 'cliMain.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'silent',
});

const loaded = await import(pathToFileURL(outfile).href);
try {
  loaded.main(process.argv.slice(2));
} finally {
  rmSync(outdir, { recursive: true, force: true });
}
