import { defineStore } from 'pinia'

import { sessionRepo } from '../services/repositories/sessionRepo'

export const useSessionStore = defineStore('session', {
  state: () => ({
    initialized: false,
    userId: null as string | null,
    currentFamilyId: null as string | null,
  }),

  actions: {
    async initSession() {
      const userId = await sessionRepo.getCurrentUserId()
      const currentFamilyId = await sessionRepo.getCurrentFamilyId()

      this.userId = userId
      this.currentFamilyId = currentFamilyId
      this.initialized = true
    },

    async switchFamily(familyId: string | null) {
      await sessionRepo.setCurrentFamilyId(familyId)
      this.currentFamilyId = familyId
    },
  },
})

