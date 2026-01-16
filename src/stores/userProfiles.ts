import { defineStore } from 'pinia'

import type { ID } from '../domain/models'
import type { UserProfile } from '../services/repositories/userProfileRepo'
import { userProfileRepo } from '../services/repositories/userProfileRepo'
import { useSessionStore } from './session'

export const useUserProfileStore = defineStore('userProfiles', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    profilesByUserId: {} as Record<ID, UserProfile>,
    loadedUserIds: {} as Record<ID, boolean>,
  }),

  actions: {
    async loadProfiles(userIds: ID[]) {
      const unique = Array.from(new Set(userIds.filter((x) => typeof x === 'string' && x.length > 0)))
      const missing = unique.filter((id) => !this.loadedUserIds[id])
      if (missing.length === 0) return

      this.loading = true
      this.errorMessage = null
      try {
        const results = await Promise.all(missing.map((id) => userProfileRepo.getProfile(id)))
        for (let i = 0; i < missing.length; i++) {
          const userId = missing[i]
          if (!userId) continue
          const profile = results[i] ?? null
          if (profile) this.profilesByUserId[userId] = profile
          this.loadedUserIds[userId] = true
        }
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    resolveDisplayName(userId: ID): string | null {
      const raw = this.profilesByUserId[userId]?.displayName ?? ''
      const trimmed = raw.trim()
      return trimmed ? trimmed : null
    },

    resolveAvatarId(userId: ID): string | null {
      const raw = this.profilesByUserId[userId]?.avatarId ?? ''
      const trimmed = raw.trim()
      return trimmed ? trimmed : null
    },

    async setMyDisplayName(displayName: string) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      await userProfileRepo.setDisplayName(session.userId, displayName)
      // Reload my profile to keep local cache consistent.
      this.loadedUserIds[session.userId] = false
      await this.loadProfiles([session.userId])
    },

    async setMyAvatarId(avatarId: string | null) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      await userProfileRepo.setAvatarId(session.userId, avatarId)
      // Reload my profile to keep local cache consistent.
      this.loadedUserIds[session.userId] = false
      await this.loadProfiles([session.userId])
    },
  },
})
