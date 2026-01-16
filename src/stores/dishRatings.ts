import { defineStore } from 'pinia'

import type { DishRating, ID, ISODate, StarRating } from '../domain/models'
import { dishRatingRepo } from '../services/repositories/dishRatingRepo'
import { useSessionStore } from './session'

export type DishRatingSummary = {
  count: number
  avgStars: number | null
  distribution: Record<StarRating, number>
}

function emptyDistribution(): Record<StarRating, number> {
  return { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
}

function summarize(items: DishRating[]): DishRatingSummary {
  const count = items.length
  if (count === 0) {
    return { count: 0, avgStars: null, distribution: emptyDistribution() }
  }

  let sum = 0
  const distribution = emptyDistribution()
  for (const r of items) {
    sum += r.stars
    distribution[r.stars] = (distribution[r.stars] ?? 0) + 1
  }
  return { count, avgStars: sum / count, distribution }
}

export const useDishRatingsStore = defineStore('dishRatings', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    activeFamilyId: null as ID | null,
    items: [] as DishRating[],
  }),

  getters: {
    getDishRatings(state) {
      return (dishId: ID): DishRating[] => state.items.filter((r) => r.dishId === dishId)
    },

    getDishSummary() {
      return (dishId: ID): DishRatingSummary => summarize(this.getDishRatings(dishId))
    },

    getMyCookedDishRating(state) {
      return (dayDishId: ID, userId: ID): DishRating | null =>
        state.items.find((r) => r.dayDishId === dayDishId && r.userId === userId) ?? null
    },

    getMyLatestDishRating(state) {
      return (dishId: ID, userId: ID): DishRating | null => {
        const mine = state.items.filter((r) => r.dishId === dishId && r.userId === userId)
        if (mine.length <= 0) return null
        return mine.reduce((latest, cur) => (latest.updatedAt >= cur.updatedAt ? latest : cur))
      }
    },
  },

  actions: {
    reset() {
      this.loading = false
      this.errorMessage = null
      this.activeFamilyId = null
      this.items = []
    },

    async ensureLoaded(familyId?: ID) {
      const session = useSessionStore()
      const resolvedFamilyId = familyId ?? session.currentFamilyId
      if (!resolvedFamilyId) return

      if (this.activeFamilyId === resolvedFamilyId) return

      this.loading = true
      this.errorMessage = null
      try {
        this.items = await dishRatingRepo.listAllRatings(resolvedFamilyId)
        this.activeFamilyId = resolvedFamilyId
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async setMyRating(input: { dishId: ID; dayDishId: ID; date: ISODate; stars: number; comment?: string }) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dishRatingRepo.setMyCookedDishRating(session.currentFamilyId, {
          dishId: input.dishId,
          dayDishId: input.dayDishId,
          date: input.date,
          userId: session.userId,
          stars: input.stars,
          comment: input.comment,
        })

        const index = this.items.findIndex((r) => r.id === updated.id)
        if (index >= 0) {
          const next = [...this.items]
          next[index] = updated
          this.items = next
        } else {
          this.items = [updated, ...this.items]
        }

        this.activeFamilyId = session.currentFamilyId
        return updated
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '保存失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async removeMyRating(dayDishId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        await dishRatingRepo.removeMyCookedDishRating(session.currentFamilyId, dayDishId, session.userId)
        this.items = this.items.filter((r) => !(r.dayDishId === dayDishId && r.userId === session.userId))
        this.activeFamilyId = session.currentFamilyId
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async removeRatingsByDayDishId(dayDishId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        await dishRatingRepo.removeRatingsByDayDishId(session.currentFamilyId, dayDishId)
        this.items = this.items.filter((r) => r.dayDishId !== dayDishId)
        this.activeFamilyId = session.currentFamilyId
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },
  },
})
