import type { ID } from '../domain/models'
import { useMemberAliasStore } from '../stores/memberAliases'
import { useSessionStore } from '../stores/session'
import { useUserProfileStore } from '../stores/userProfiles'

export type UserLabelOptions = {
  /**
   * When omitted, defaults to the current family in session.
   * When null, will only use global displayName -> userId fallback.
   */
  familyId?: ID | null
  /**
   * Mark current user in the label. Defaults to true.
   */
  markMe?: boolean
  /**
   * Suffix for "me" marker. Defaults to "(我)".
   */
  meSuffix?: string
}

/**
 * Unified user label resolver:
 * family alias > global displayName > userId fallback.
 */
export function useUserLabel() {
  const session = useSessionStore()
  const aliases = useMemberAliasStore()
  const profiles = useUserProfileStore()

  async function ensureLoaded(userIds: ID[], familyId?: ID | null) {
    const fid = familyId ?? session.currentFamilyId ?? null
    if (fid) await aliases.loadAliases(fid)
    await profiles.loadProfiles(userIds)
  }

  function label(userId: ID, options: UserLabelOptions = {}): string {
    const fid = options.familyId ?? session.currentFamilyId ?? null
    const base = aliases.resolveUserLabel(fid, userId)

    const shouldMarkMe = options.markMe ?? true
    if (shouldMarkMe && session.userId && userId === session.userId) {
      return `${base}${options.meSuffix ?? '(我)'}`
    }
    return base
  }

  return { label, ensureLoaded }
}

