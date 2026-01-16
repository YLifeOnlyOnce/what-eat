import { defineStore } from 'pinia'

import type { Dish, DishCategory, DishStatus, ID } from '../domain/models'
import { dishRepo } from '../services/repositories/dishRepo'
import { familyRepo } from '../services/repositories/familyRepo'
import { notificationRepo } from '../services/repositories/notificationRepo'
import { useSessionStore } from './session'

export type DishFilters = {
  status: DishStatus
  category: DishCategory | 'ALL'
  keyword: string
}

async function notifyAllFamilyMembers(
  familyId: ID,
  input: { type: 'DISH_CREATED'; title: string; payload: Record<string, unknown> }
): Promise<void> {
  const familyName = (await familyRepo.getFamily(familyId))?.name ?? familyId
  // Enrich payload so notification list can show which family this is for (helps multi-family users).
  const payload = { ...input.payload, familyId, familyName }
  const title = input.title.startsWith('【') ? input.title : `【${familyName}】${input.title}`
  const members = await familyRepo.listMembers(familyId)
  const userIds = members.map((m) => m.userId)
  await Promise.all(userIds.map((userId) => notificationRepo.create(userId, { type: input.type, title, payload })))
}

export const useDishesStore = defineStore('dishes', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    items: [] as Dish[],
    filters: {
      status: 'ACTIVE' as DishStatus,
      category: 'ALL' as DishFilters['category'],
      keyword: '',
    },
  }),

  actions: {
    async loadDishes(familyId?: ID) {
      const session = useSessionStore()
      const resolvedFamilyId = familyId ?? session.currentFamilyId
      if (!resolvedFamilyId) return

      this.loading = true
      this.errorMessage = null
      try {
        const category = this.filters.category === 'ALL' ? undefined : this.filters.category
        this.items = await dishRepo.listDishes(resolvedFamilyId, {
          status: this.filters.status,
          category,
          keyword: this.filters.keyword,
        })
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    setKeyword(keyword: string) {
      this.filters.keyword = keyword
    },

    setStatus(status: DishStatus) {
      this.filters.status = status
    },

    setCategory(category: DishFilters['category']) {
      this.filters.category = category
    },

    async createDish(input: {
      name: string
      category: DishCategory
      imageUrl: string
      estimatedCostYuan?: number
      caloriesKcal?: number
      tags?: string[]
    }) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      // Use a local const so type-narrowing survives `await` (session store fields are mutable).
      const createdByUserId = session.userId
      if (!createdByUserId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        const dish = await dishRepo.createDish(session.currentFamilyId, {
          ...input,
          imageUrl: input.imageUrl.trim() || undefined,
        })
        await notifyAllFamilyMembers(session.currentFamilyId, {
          type: 'DISH_CREATED',
          title: `${dish.name} 上新啦`,
          payload: { familyId: session.currentFamilyId, dishId: dish.id, createdByUserId },
        })

        await this.loadDishes(session.currentFamilyId)
        return dish.id
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '创建失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async updateDish(
      dishId: ID,
      patch: Partial<{ name: string; category: DishCategory; imageUrl: string; estimatedCostYuan: number; caloriesKcal: number; tags: string[] }>
    ) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const nextPatch = { ...patch }
        if (patch.imageUrl !== undefined) nextPatch.imageUrl = patch.imageUrl.trim()
        await dishRepo.updateDish(session.currentFamilyId, dishId, nextPatch)
        await this.loadDishes(session.currentFamilyId)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '更新失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async archiveDish(dishId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      await dishRepo.archiveDish(session.currentFamilyId, dishId)
      await this.loadDishes(session.currentFamilyId)
    },

    async activateDish(dishId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      await dishRepo.activateDish(session.currentFamilyId, dishId)
      await this.loadDishes(session.currentFamilyId)
    },

    async getDish(dishId: ID): Promise<Dish | null> {
      const session = useSessionStore()
      if (!session.currentFamilyId) return null
      return dishRepo.getDish(session.currentFamilyId, dishId)
    },
  },
})
