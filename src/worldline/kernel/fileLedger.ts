import { createRevisionStore, type RevisionStore } from './revisionStore';
import type { CanonicalRevision, CanonicalWorldState } from './types';

export interface LedgerDirectory {
  read(path: string): string | null;
  writeNew(path: string, contents: string): void;
  list(prefix: string): string[];
}

export interface FounderLedger extends RevisionStore {
  putRecord(collection: string, id: string, value: unknown): void;
  getRecord<T>(collection: string, id: string): T | null;
  listRecords(collection: string): string[];
  exportSnapshot(): string;
}

function headKey(worldId: string, branchId: string): string {
  return `${encodeURIComponent(worldId)}__${encodeURIComponent(branchId)}`;
}

function parseHeadPath(path: string): { worldId: string; branchId: string; sequence: number } | null {
  const match = /^heads\/(.+)\/(\d+)\.json$/.exec(path);
  if (!match) return null;
  const [worldId, branchId] = match[1].split('__');
  if (!worldId || !branchId) return null;
  return { worldId: decodeURIComponent(worldId), branchId: decodeURIComponent(branchId), sequence: Number(match[2]) };
}

export function createMemoryDirectory(initial?: Record<string, string>): LedgerDirectory & { snapshot(): Record<string, string> } {
  const files = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    read(path) {
      return files.get(path) ?? null;
    },
    writeNew(path, contents) {
      if (files.has(path)) throw new Error(`Append-only ledger already contains ${path}`);
      files.set(path, contents);
    },
    list(prefix) {
      return [...files.keys()].filter((path) => path.startsWith(prefix)).sort();
    },
    snapshot() {
      return Object.fromEntries([...files.entries()].sort(([a], [b]) => a.localeCompare(b)));
    },
  };
}

export function exportLedgerSnapshot(directory: LedgerDirectory): string {
  const files = Object.fromEntries(directory.list('').map((path) => [path, directory.read(path) ?? '']));
  return JSON.stringify({ schema: 'worldline-file-ledger-v1', files });
}

export function importLedgerSnapshot(text: string): LedgerDirectory {
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || (parsed as { schema?: string }).schema !== 'worldline-file-ledger-v1') {
    throw new Error('Ledger snapshot schema is not worldline-file-ledger-v1');
  }
  const files = (parsed as { files?: unknown }).files;
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Ledger snapshot files must be an object');
  const entries = Object.entries(files as Record<string, unknown>).map(([path, contents]) => {
    if (typeof contents !== 'string') throw new Error(`Ledger file ${path} is not text`);
    return [path, contents] as const;
  });
  return createMemoryDirectory(Object.fromEntries(entries));
}

function recordPath(collection: string, id: string): string {
  if (!/^[a-z0-9][a-z0-9._:-]*$/i.test(collection)) throw new Error(`Unsafe ledger collection ${collection}`);
  if (id.includes('/') || id.includes('..')) throw new Error(`Unsafe ledger id ${id}`);
  return `${collection}/${id}.json`;
}

export function createFounderLedger(directory: LedgerDirectory): FounderLedger {
  const memory = createRevisionStore();
  const revisionPaths = directory.list('revisions/');
  const loaded: Array<{ revision: CanonicalRevision; state: CanonicalWorldState }> = [];
  for (const path of revisionPaths) {
    const text = directory.read(path);
    if (!text) continue;
    const parsed = JSON.parse(text) as { revision: CanonicalRevision; state: CanonicalWorldState };
    loaded.push(parsed);
  }
  loaded.sort((a, b) => a.revision.sequence - b.revision.sequence || a.revision.revisionId.localeCompare(b.revision.revisionId));
  for (const item of loaded) memory.putRevision(item.revision, item.state);

  return {
    putRevision(revision, state) {
      memory.putRevision(revision, state);
      directory.writeNew(`revisions/${revision.revisionId}.json`, JSON.stringify({ revision, state }));
      directory.writeNew(`heads/${headKey(revision.worldId, revision.branchId)}/${revision.sequence}.json`, JSON.stringify({ revisionId: revision.revisionId }));
    },
    getRevision(revisionId) {
      return memory.getRevision(revisionId);
    },
    getBranchHead(worldId, branchId) {
      const prefix = `heads/${headKey(worldId, branchId)}/`;
      const paths = directory.list(prefix);
      if (paths.length === 0) return memory.getBranchHead(worldId, branchId);
      const latest = paths
        .map((path) => parseHeadPath(path))
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => a.sequence - b.sequence)
        .at(-1);
      if (!latest) return null;
      const text = directory.read(`heads/${headKey(worldId, branchId)}/${latest.sequence}.json`);
      if (!text) return null;
      const pointer = JSON.parse(text) as { revisionId: string };
      return memory.getRevision(pointer.revisionId)?.revision ?? null;
    },
    putRecord(collection, id, value) {
      directory.writeNew(recordPath(collection, id), JSON.stringify(value));
    },
    getRecord<T>(collection: string, id: string): T | null {
      const text = directory.read(recordPath(collection, id));
      return text ? JSON.parse(text) as T : null;
    },
    listRecords(collection) {
      return directory.list(`${collection}/`).map((path) => path.slice(collection.length + 1, -'.json'.length));
    },
    exportSnapshot() {
      return exportLedgerSnapshot(directory);
    },
  };
}
