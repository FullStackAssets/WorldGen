import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { createFounderLedger, type LedgerDirectory } from '../src/worldline/kernel/fileLedger';
import { executeFounderCommand } from '../src/worldline/scenario/founderCli';

function walk(root: string, dir: string, out: string[]): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(root, full, out);
    else out.push(relative(root, full).split('\\').join('/'));
  }
}

export function createNodeLedgerDirectory(root: string): LedgerDirectory {
  return {
    read(path) {
      const full = join(root, path);
      return existsSync(full) ? readFileSync(full, 'utf8') : null;
    },
    writeNew(path, contents) {
      const full = join(root, path);
      if (existsSync(full)) throw new Error(`Append-only ledger already contains ${path}`);
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, contents, { flag: 'wx' });
    },
    list(prefix) {
      const paths: string[] = [];
      walk(root, root, paths);
      return paths.filter((path) => path.startsWith(prefix)).sort();
    },
  };
}

export function main(argv: string[]): void {
  const root = process.env.WORLDLINE_LEDGER ?? '.worldline/ledger';
  const ledger = createFounderLedger(createNodeLedgerDirectory(root));
  const result = executeFounderCommand(argv, ledger);
  process.stdout.write(`${result.text}\n`);
}
