import type { ID, ISODateTime } from '../../domain/models'
import { readJson, removeKey, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

export type UserProfile = {
  userId: ID
  /**
   * Global display name across families. Optional so we can keep avatar even if name is cleared.
   */
  displayName?: string
  /**
   * Built-in avatar id (file name under src/assets/avatar).
   */
  avatarId?: string
  updatedAt: ISODateTime
}

function readProfile(userId: ID): UserProfile | null {
  const existing = readJson<UserProfile>(STORAGE_KEYS.userProfile(userId))
  if (!existing || typeof existing !== 'object') return null
  if (existing.userId !== userId) return null
  if ('displayName' in existing && typeof existing.displayName !== 'string') return null
  if ('avatarId' in existing && typeof existing.avatarId !== 'string') return null
  if (typeof existing.updatedAt !== 'string') return null
  return existing
}

export const userProfileRepo = {
  async getProfile(userId: ID): Promise<UserProfile | null> {
    return readProfile(userId)
  },

  async getDisplayName(userId: ID): Promise<string | null> {
    const raw = readProfile(userId)?.displayName ?? ''
    const trimmed = raw.trim()
    return trimmed ? trimmed : null
  },

  async setDisplayName(userId: ID, displayName: string | null): Promise<void> {
    const trimmed = (displayName ?? '').trim()
    const current = readProfile(userId)

    // Empty means "clear global name", but should not wipe avatar selection.
    const nextDisplayName = trimmed ? trimmed : null
    const nextAvatarId = current?.avatarId ?? null

    if (!nextDisplayName && !nextAvatarId) {
      removeKey(STORAGE_KEYS.userProfile(userId))
      return
    }

    const next: UserProfile = {
      userId,
      updatedAt: new Date().toISOString(),
      ...(nextDisplayName ? { displayName: nextDisplayName } : {}),
      ...(nextAvatarId ? { avatarId: nextAvatarId } : {}),
    }

    writeJson(STORAGE_KEYS.userProfile(userId), next)
  },

  async getAvatarId(userId: ID): Promise<string | null> {
    const raw = readProfile(userId)?.avatarId ?? ''
    const trimmed = raw.trim()
    return trimmed ? trimmed : null
  },

  async setAvatarId(userId: ID, avatarId: string | null): Promise<void> {
    const trimmed = (avatarId ?? '').trim()
    const current = readProfile(userId)

    const nextAvatarId = trimmed ? trimmed : null
    const nextDisplayName = (current?.displayName ?? '').trim() || null

    if (!nextDisplayName && !nextAvatarId) {
      removeKey(STORAGE_KEYS.userProfile(userId))
      return
    }

    const next: UserProfile = {
      userId,
      updatedAt: new Date().toISOString(),
      ...(nextDisplayName ? { displayName: nextDisplayName } : {}),
      ...(nextAvatarId ? { avatarId: nextAvatarId } : {}),
    }
    writeJson(STORAGE_KEYS.userProfile(userId), next)
  },
}
