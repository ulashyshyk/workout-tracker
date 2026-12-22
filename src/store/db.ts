import type { Data } from '../model/backup.ts';
import type { Settings } from '../model/types.ts';

/** Record stores and the field each is keyed by. "kv" holds single values such as the settings. */
const STORES = { workouts: 'id', routines: 'id', exercises: 'id', weighIns: 'day', kv: 'key' } as const;
type StoreName = keyof typeof STORES;

const TIMEOUT = 6000;
let connection: Promise<IDBDatabase> | null = null;

function connect(): Promise<IDBDatabase> {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open('workout-tracker', 1);
    open.onupgradeneeded = () => {
      for (const [name, keyPath] of Object.entries(STORES)) {
        if (!open.result.objectStoreNames.contains(name)) open.result.createObjectStore(name, { keyPath });
      }
    };
    open.onsuccess = () => {
      const db = open.result;
      db.onclose = () => { connection = null; };
      db.onversionchange = () => { db.close(); connection = null; };
      resolve(db);
    };
    open.onerror = () => reject(open.error);
  });
  return connection;
}

async function attempt<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => T): Promise<T> {
  const run = connect().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(Object.keys(STORES), mode);
    const result = work(tx);
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? new Error('The save was cancelled'));
  }));
  let timer = 0;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Storage did not answer')), TIMEOUT) as unknown as number; });
  return Promise.race([run, late]).finally(() => clearTimeout(timer));
}

/**
 * iOS can drop the database connection while the app sits in the background, and every
 * call on the old one then fails. So a failed call gets one more try on a new connection.
 */
async function transact<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => T): Promise<T> {
  try {
    return await attempt(mode, work);
  } catch {
    connection?.then((db) => db.close()).catch(() => {});
    connection = null;
    return attempt(mode, work);
  }
}

/** Writes run one after another, so a retried old value can never land on top of a newer one. */
let queue: Promise<unknown> = Promise.resolve();
function write(work: (tx: IDBTransaction) => void): Promise<void> {
  const next = queue.then(() => transact('readwrite', work));
  queue = next.catch(() => {});
  return next;
}

type Loaded = Omit<Data, 'settings'> & { settings: Settings | null };

export async function loadAll(): Promise<Loaded> {
  const got = await transact('readonly', (tx) => {
    const all = (name: StoreName) => tx.objectStore(name).getAll();
    return { workouts: all('workouts'), routines: all('routines'), exercises: all('exercises'), weighIns: all('weighIns'), kv: all('kv') };
  });
  const kv = new Map((got.kv.result as { key: string; value: unknown }[]).map((x) => [x.key, x.value]));
  return {
    workouts: got.workouts.result,
    routines: got.routines.result,
    exercises: got.exercises.result,
    weighIns: got.weighIns.result,
    notes: (kv.get('notes') as Record<string, string>) ?? {},
    settings: (kv.get('settings') as Settings) ?? null,
  };
}

export const put = (store: Exclude<StoreName, 'kv'>, ...items: object[]) =>
  write((tx) => items.forEach((x) => tx.objectStore(store).put(x)));

export const putValue = (key: 'settings' | 'notes', value: unknown) =>
  write((tx) => { tx.objectStore('kv').put({ key, value }); });

export const remove = (store: Exclude<StoreName, 'kv'>, key: string) =>
  write((tx) => { tx.objectStore(store).delete(key); });

/** Makes the database match `data` exactly, all or nothing. */
export const replaceAll = (data: Data) =>
  write((tx) => {
    for (const name of Object.keys(STORES) as StoreName[]) tx.objectStore(name).clear();
    for (const name of ['workouts', 'routines', 'exercises', 'weighIns'] as const) {
      data[name].forEach((x) => tx.objectStore(name).put(x));
    }
    tx.objectStore('kv').put({ key: 'settings', value: data.settings });
    tx.objectStore('kv').put({ key: 'notes', value: data.notes });
  });
