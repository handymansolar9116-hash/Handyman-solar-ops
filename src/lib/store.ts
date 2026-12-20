import { sql } from "./db";
import { normalizeStoreDeals } from "./office";
import { createSeedStore, emptyStore } from "./seed";
import type { CrmStore } from "./types";

export interface CrmRepository {
  read(): Promise<CrmStore>;
  write(store: CrmStore): Promise<void>;
  update(mutator: (store: CrmStore) => void): Promise<CrmStore>;
}

const STORE_ID = "main";

let writeChain: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function parsePayload(payload: unknown): CrmStore {
  if (typeof payload === "string") {
    return JSON.parse(payload) as CrmStore;
  }
  return payload as CrmStore;
}

async function ensureStore(): Promise<CrmStore> {
  const rows = await sql<{ payload: unknown }>(
    "select payload from crm_documents where id = $1",
    [STORE_ID],
  );
  if (rows[0]) {
    const store = parsePayload(rows[0].payload);
    if (normalizeStoreDeals(store)) {
      await sql(
        `insert into crm_documents (id, payload, updated_at)
         values ($1, $2::jsonb, now())
         on conflict (id) do update set payload = excluded.payload, updated_at = now()`,
        [STORE_ID, JSON.stringify(store)],
      );
    }
    return store;
  }
  const seed = createSeedStore();
  await sql(
    "insert into crm_documents (id, payload, updated_at) values ($1, $2::jsonb, now()) on conflict (id) do nothing",
    [STORE_ID, JSON.stringify(seed)],
  );
  const seeded = await sql<{ payload: unknown }>(
    "select payload from crm_documents where id = $1",
    [STORE_ID],
  );
  return seeded[0] ? parsePayload(seeded[0].payload) : seed;
}

export class PostgresRepository implements CrmRepository {
  async read(): Promise<CrmStore> {
    return ensureStore();
  }

  async write(store: CrmStore): Promise<void> {
    await sql(
      `insert into crm_documents (id, payload, updated_at)
       values ($1, $2::jsonb, now())
       on conflict (id) do update set payload = excluded.payload, updated_at = now()`,
      [STORE_ID, JSON.stringify(store)],
    );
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
  globalRepo.crmRepo ??= new PostgresRepository();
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
