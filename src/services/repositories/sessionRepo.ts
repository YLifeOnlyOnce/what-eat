import { readJson, removeKey, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

type SessionStateV1 = {
  userId: string
  currentFamilyId: string | null
  updatedAt: string
}

function getDefaultSession(): SessionStateV1 {
  return {
    // v0.1 原型阶段：暂用固定 userId，后续接入真实登录后替换。
    userId: 'u_demo',
    currentFamilyId: null,
    updatedAt: new Date().toISOString(),
  }
}

function readSession(): SessionStateV1 {
  const existing = readJson<SessionStateV1>(STORAGE_KEYS.session)
  if (!existing) return getDefaultSession()

  if (typeof existing.userId !== 'string') return getDefaultSession()
  const currentFamilyId =
    existing.currentFamilyId === null || typeof existing.currentFamilyId === 'string'
      ? existing.currentFamilyId
      : null

  return {
    userId: existing.userId,
    currentFamilyId,
    updatedAt: typeof existing.updatedAt === 'string' ? existing.updatedAt : new Date().toISOString(),
  }
}

function writeSession(patch: Partial<SessionStateV1>): void {
  const current = readSession()
  const next: SessionStateV1 = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  }
  writeJson(STORAGE_KEYS.session, next)
}

export const sessionRepo = {
  async getCurrentUserId(): Promise<string> {
    return readSession().userId
  },

  async getCurrentFamilyId(): Promise<string | null> {
    return readSession().currentFamilyId
  },

  async setCurrentFamilyId(familyId: string | null): Promise<void> {
    writeSession({ currentFamilyId: familyId })
  },

  async resetSession(): Promise<void> {
    removeKey(STORAGE_KEYS.session)
  },
}

