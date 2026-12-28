import type { Library, Media } from '../types'

// IndexedDB rather than localStorage: a large library with its relations
// outgrows the ~5 MB localStorage quota.
const DB_NAME = 'aniflow'
const STORE = 'libraries'

/** Bump when the shape of `CachedLibrary` changes: older entries are dropped. */
const VERSION = 3

export interface CachedLibrary {
  library: Library
  extras: Map<number, Media>
}

const keyFor = (username: string) => username.trim().toLowerCase()

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, VERSION)
    open.onupgradeneeded = () => {
      const db = open.result
      if (db.objectStoreNames.contains(STORE)) db.deleteObjectStore(STORE)
      db.createObjectStore(STORE)
    }
    open.onsuccess = () => {
      resolve(open.result)
    }
    open.onerror = () => {
      reject(open.error ?? new Error('IndexedDB unavailable'))
    }
  })
}

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode)
      const request = action(transaction.objectStore(STORE))
      transaction.oncomplete = () => {
        resolve(request.result)
      }
      transaction.onabort = () => {
        reject(transaction.error ?? new Error('IndexedDB transaction aborted'))
      }
    })
  } finally {
    db.close()
  }
}

// The cache only saves requests: when the browser refuses it (private mode,
// full disk), the app keeps working from the network.

export async function readCache(username: string): Promise<CachedLibrary | undefined> {
  try {
    return await run(
      'readonly',
      (store) => store.get(keyFor(username)) as IDBRequest<CachedLibrary>,
    )
  } catch (error) {
    console.warn('cache read failed', error)
    return undefined
  }
}

export async function writeCache(cached: CachedLibrary): Promise<void> {
  try {
    await run('readwrite', (store) => store.put(cached, keyFor(cached.library.username)))
  } catch (error) {
    console.warn('cache write failed', error)
  }
}

/** Free the space used by the localStorage cache of earlier versions. */
export function dropLegacyCache(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^items_v\d+:/.test(key)) localStorage.removeItem(key)
    }
  } catch (error) {
    console.warn('legacy cache cleanup failed', error)
  }
}
