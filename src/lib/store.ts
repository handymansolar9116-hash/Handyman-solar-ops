import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createSeedStore, emptyStore } from "./seed";
import type { CrmStore } from "./types";

export interface CrmRepository {
  read(): Promise<CrmStore>;
  write(store: CrmStore): Promise<void>;
  update(mutator: (store: CrmStore) => void): Promise<CrmStore>;
}

const DATA_DIR = path.join(process.cwd(), "data");
const DATA_FILE = process.env.CRM_DATA_PATH || path.join(DATA_DIR, "crm-store.json");

let writeChain: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function ensureStoreFile(): Promise<void> {
  try {
    await readFile(DATA_FILE, "utf8");
  } catch {
    await mkdir(path.dirname(DATA_FILE), { recursive: true });
    await atomicWrite(createSeedStore());
  }
}

async function atomicWrite(store: CrmStore): Promise<void> {
  await mkdir(path.dirname(DATA_FILE), { recursive: true });
  const temp = `${DATA_FILE}.${process.pid}.tmp`;
  await writeFile(temp, JSON.stringify(store, null, 2), "utf8");
  await rename(temp, DATA_FILE);
}

export class JsonFileRepository implements CrmRepository {
  async read(): Promise<CrmStore> {
    await ensureStoreFile();
    const raw = await readFile(DATA_FILE, "utf8");
    return JSON.parse(raw) as CrmStore;
  }

  async write(store: CrmStore): Promise<void> {
    await atomicWrite(store);
  }

  async update(mutator: (store: CrmStore) => void): Promise<CrmStore> {
    return withLock(async () => {
      const store = await this.read();
      mutator(store);
      store.usingSampleData = store.deals.some((deal) => deal.isSample);
      await this.write(store);
      return store;
    });
  }
}

const globalRepo = globalThis as unknown as { crmRepo?: CrmRepository };

export function getRepository(): CrmRepository {
  globalRepo.crmRepo ??= new JsonFileRepository();
  return globalRepo.crmRepo;
}

export async function readStore(): Promise<CrmStore> {
  return getRepository().read();
}

export async function updateStore(
  mutator: (store: CrmStore) => void,
): Promise<CrmStore> {
  return getRepository().update(mutator);
}

export async function resetSampleData(): Promise<CrmStore> {
  return withLock(async () => {
    const seed = createSeedStore();
    await getRepository().write(seed);
    return seed;
  });
}

export async function clearSampleData(): Promise<CrmStore> {
  return withLock(async () => {
    const empty = emptyStore();
    await getRepository().write(empty);
    return empty;
  });
}
