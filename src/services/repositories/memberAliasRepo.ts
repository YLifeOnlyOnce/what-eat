import type { ID, ISODateTime } from '../../domain/models'
import { readJson, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

export type MemberAliasRecord = {
  alias: string
  updatedAt: ISODateTime
}

// Family-scoped nickname/alias map: userId -> { alias, updatedAt }
export type MemberAliasesByUser = Record<ID, MemberAliasRecord>

function readAliases(familyId: ID): MemberAliasesByUser {
  const existing = readJson<MemberAliasesByUser>(STORAGE_KEYS.memberAliases(familyId))
  if (!existing || typeof existing !== 'object') return {}

  const next: MemberAliasesByUser = {}
  for (const [userId, value] of Object.entries(existing)) {
    if (!userId) continue
    if (!value || typeof value !== 'object') continue

    const alias = (value as Record<string, unknown>).alias
    if (typeof alias !== 'string') continue

    const updatedAtRaw = (value as Record<string, unknown>).updatedAt
    const updatedAt = typeof updatedAtRaw === 'string' ? updatedAtRaw : new Date().toISOString()
    next[userId] = { alias, updatedAt }
  }

  return next
}

function writeAliases(familyId: ID, aliases: MemberAliasesByUser): void {
  writeJson(STORAGE_KEYS.memberAliases(familyId), aliases)
}

export const memberAliasRepo = {
  async listAliases(familyId: ID): Promise<MemberAliasesByUser> {
    return readAliases(familyId)
  },

  async getAlias(familyId: ID, userId: ID): Promise<string | null> {
    const hit = readAliases(familyId)[userId]?.alias ?? ''
    const trimmed = hit.trim()
    return trimmed ? trimmed : null
  },

  async setAlias(familyId: ID, userId: ID, alias: string | null): Promise<void> {
    const trimmed = (alias ?? '').trim()
    const next = readAliases(familyId)

    // Empty string means "clear my alias" so we don't keep redundant data.
    if (!trimmed) {
      if (next[userId]) {
        delete next[userId]
        writeAliases(familyId, next)
      }
      return
    }

    next[userId] = {
      alias: trimmed,
      updatedAt: new Date().toISOString(),
    }
    writeAliases(familyId, next)
  },
}

