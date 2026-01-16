import { defineStore } from 'pinia'

import type { DayDishSource, DayRecord, ID, ISODate } from '../domain/models'
import { dayRepo } from '../services/repositories/dayRepo'
import { useDishRatingsStore } from './dishRatings'
import { useSessionStore } from './session'

export const useDaysStore = defineStore('days', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    activeMonth: null as string | null,
    records: [] as DayRecord[],
  }),

  actions: {
    reset() {
      this.loading = false
      this.errorMessage = null
      this.activeMonth = null
      this.records = []
    },

    async loadMonth(yyyyMm: string, familyId?: ID) {
      const session = useSessionStore()
      const resolvedFamilyId = familyId ?? session.currentFamilyId
      if (!resolvedFamilyId) return

      this.loading = true
      this.errorMessage = null
      try {
        this.records = await dayRepo.getMonthRecords(resolvedFamilyId, yyyyMm)
        this.activeMonth = yyyyMm
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    getRecord(date: ISODate): DayRecord | null {
      return this.records.find((r) => r.date === date) ?? null
    },

    upsertLocalRecord(record: DayRecord) {
      const index = this.records.findIndex((r) => r.date === record.date)
      if (index >= 0) {
        const next = [...this.records]
        next[index] = record
        this.records = next
        return
      }
      this.records = [...this.records, record].sort((a, b) => (a.date > b.date ? 1 : -1))
    },

    removeLocalRecord(date: ISODate) {
      this.records = this.records.filter((r) => r.date !== date)
    },

    async addPlannedDish(date: ISODate, dishId: ID, input?: { source?: DayDishSource; sourceVoteId?: ID }) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dayRepo.addPlannedDish(session.currentFamilyId, date, {
          dishId,
          source: input?.source,
          sourceVoteId: input?.sourceVoteId,
        })
        this.upsertLocalRecord(updated)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '添加失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async removePlannedDish(date: ISODate, dayDishId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dayRepo.removePlannedDish(session.currentFamilyId, date, dayDishId)
        if (updated) this.upsertLocalRecord(updated)
        else this.removeLocalRecord(date)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '删除失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async addCookedDish(date: ISODate, dishId: ID, cookedByUserIds?: ID[]) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dayRepo.addCookedDish(session.currentFamilyId, date, { dishId, cookedByUserIds })
        this.upsertLocalRecord(updated)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '添加失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async removeCookedDish(date: ISODate, dayDishId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dayRepo.removeCookedDish(session.currentFamilyId, date, dayDishId)
        const ratings = useDishRatingsStore()
        await ratings.removeRatingsByDayDishId(dayDishId)
        if (updated) this.upsertLocalRecord(updated)
        else this.removeLocalRecord(date)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '删除失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async setCookedByUserIds(date: ISODate, dayDishId: ID, cookedByUserIds: ID[]) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dayRepo.setCookedByUserIds(session.currentFamilyId, date, dayDishId, cookedByUserIds)
        this.upsertLocalRecord(updated)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '更新失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async movePlannedToCooked(date: ISODate, plannedDayDishId: ID, cookedByUserIds?: ID[]) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const updated = await dayRepo.movePlannedToCooked(session.currentFamilyId, date, plannedDayDishId, cookedByUserIds ?? [])
        this.upsertLocalRecord(updated)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },
  },
})
