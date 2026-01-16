import { defineStore } from 'pinia'

import type { ID } from '../domain/models'
import type { MemberAliasesByUser } from '../services/repositories/memberAliasRepo'
import { memberAliasRepo } from '../services/repositories/memberAliasRepo'
import { useUserProfileStore } from './userProfiles'
import { useSessionStore } from './session'

export const useMemberAliasStore = defineStore('memberAliases', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    // familyId -> (userId -> { alias, updatedAt })
    aliasesByFamily: {} as Record<ID, MemberAliasesByUser>,
    loadedFamilies: {} as Record<ID, boolean>,
  }),

  actions: {
    async loadAliases(familyId: ID) {
      if (this.loadedFamilies[familyId]) return

      this.loading = true
      this.errorMessage = null
      try {
        this.aliasesByFamily[familyId] = await memberAliasRepo.listAliases(familyId)
        this.loadedFamilies[familyId] = true
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async reloadAliases(familyId: ID) {
      this.loading = true
      this.errorMessage = null
      try {
        this.aliasesByFamily[familyId] = await memberAliasRepo.listAliases(familyId)
        this.loadedFamilies[familyId] = true
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    resolveUserLabel(familyId: ID | null, userId: ID): string {
      const profiles = useUserProfileStore()
      if (!familyId) return profiles.resolveDisplayName(userId) ?? userId
      const alias = this.aliasesByFamily[familyId]?.[userId]?.alias ?? ''
      const trimmed = alias.trim()
      if (trimmed) return trimmed

      // Fallback: global display name (cross-family).
      return profiles.resolveDisplayName(userId) ?? userId
    },

    async setMyAlias(familyId: ID, alias: string) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      await memberAliasRepo.setAlias(familyId, session.userId, alias)
      await this.reloadAliases(familyId)
    },
  },
})
