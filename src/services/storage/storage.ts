import { CURRENT_SCHEMA_VERSION, STORAGE_KEYS } from './constants'

type StorageMetaV1 = {
  schemaVersion: 1
  createdAt: string
}

function getLocalStorage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function safeJsonParse<T>(value: string): T | null {
  try {
    return JSON.parse(value) as T
  } catch {
    return null
  }
}

export function initStorage(): void {
  const storage = getLocalStorage()
  if (!storage) return

  const metaRaw = storage.getItem(STORAGE_KEYS.meta)
  if (!metaRaw) {
    const meta: StorageMetaV1 = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      createdAt: new Date().toISOString(),
    }
    storage.setItem(STORAGE_KEYS.meta, JSON.stringify(meta))
    return
  }

  const meta = safeJsonParse<StorageMetaV1>(metaRaw)
  if (!meta) {
    storage.removeItem(STORAGE_KEYS.meta)
    initStorage()
    return
  }

  if (meta.schemaVersion !== CURRENT_SCHEMA_VERSION) {
    // v0.1 仅定义 schemaVersion=1；后续如需要升级，在此加入 migrate(from,to)。
    meta.schemaVersion = CURRENT_SCHEMA_VERSION
    storage.setItem(STORAGE_KEYS.meta, JSON.stringify(meta))
  }
}

export function readJson<T>(key: string): T | null {
  const storage = getLocalStorage()
  if (!storage) return null

  const raw = storage.getItem(key)
  if (!raw) return null
  return safeJsonParse<T>(raw)
}

export function writeJson<T>(key: string, value: T): void {
  const storage = getLocalStorage()
  if (!storage) return
  storage.setItem(key, JSON.stringify(value))
}

export function removeKey(key: string): void {
  const storage = getLocalStorage()
  if (!storage) return
  storage.removeItem(key)
}

