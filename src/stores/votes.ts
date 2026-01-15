import { defineStore } from 'pinia'

import type { Dish, ID, ISODate, VoteBallot, VoteOption } from '../domain/models'
import { dayRepo } from '../services/repositories/dayRepo'
import { dishRepo } from '../services/repositories/dishRepo'
import { familyRepo } from '../services/repositories/familyRepo'
import { notificationRepo } from '../services/repositories/notificationRepo'
import { voteRepo } from '../services/repositories/voteRepo'
import { useSessionStore } from './session'

export type VoteWithStats = {
  id: ID
  familyId: ID
  targetDate: ISODate
  status: 'OPEN' | 'CLOSED'
  deadlineAt: string
  createdAt: string
  closedAt?: string
  createdByUserId: ID
  options: Array<
    VoteOption & {
      dish?: Dish | null
      count: number
    }
  >
  myBallot?: VoteBallot | null
}

function countByOption(ballots: VoteBallot[]): Record<ID, number> {
  const map: Record<ID, number> = {}
  for (const b of ballots) {
    const unique = [...new Set(b.optionIds ?? [])]
    for (const optionId of unique) {
      map[optionId] = (map[optionId] ?? 0) + 1
    }
  }
  return map
}

function isPast(deadlineAt: string, now = new Date()): boolean {
  const d = new Date(deadlineAt)
  if (Number.isNaN(d.getTime())) return false
  return d.getTime() <= now.getTime()
}

function pickTopDishIds(options: VoteOption[], counts: Record<ID, number>, size: number): ID[] {
  const sorted = [...options].sort((a, b) => {
    const diff = (counts[b.id] ?? 0) - (counts[a.id] ?? 0)
    if (diff !== 0) return diff
    return a.id < b.id ? -1 : 1
  })
  return sorted.slice(0, Math.max(1, size)).map((o) => o.dishId)
}

async function notifyAllFamilyMembers(
  familyId: ID,
  input: { type: 'VOTE_OPENED' | 'VOTE_CLOSED' | 'VOTE_RESULT_PUBLISHED'; title: string; payload: Record<string, unknown> }
): Promise<void> {
  const members = await familyRepo.listMembers(familyId)
  const userIds = members.map((m) => m.userId)
  await Promise.all(
    userIds.map((userId) => notificationRepo.create(userId, { type: input.type, title: input.title, payload: input.payload }))
  )
}

export const useVoteStore = defineStore('votes', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    items: [] as VoteWithStats[],
    active: null as VoteWithStats | null,
  }),

  actions: {
    reset() {
      this.loading = false
      this.errorMessage = null
      this.items = []
      this.active = null
    },

    async loadVotes() {
      const session = useSessionStore()
      if (!session.currentFamilyId) return

      this.loading = true
      this.errorMessage = null
      try {
        const votesRaw = await voteRepo.listVotes(session.currentFamilyId)
        let changed = false

        for (const v of votesRaw) {
          if (v.status !== 'OPEN') continue
          if (!isPast(v.deadlineAt)) continue

          await voteRepo.closeVote(session.currentFamilyId, v.id)

          const ballots = await voteRepo.listBallots(v.id)
          const counts = countByOption(ballots)
          const top = pickTopDishIds(v.options, counts, 3)
          await dayRepo.setPlannedFromVote(session.currentFamilyId, v.targetDate, { voteId: v.id, dishIds: top })
          await notifyAllFamilyMembers(session.currentFamilyId, {
            type: 'VOTE_RESULT_PUBLISHED',
            title: `投票结果已出炉：${v.targetDate}`,
            payload: { familyId: session.currentFamilyId, voteId: v.id, targetDate: v.targetDate, topDishIds: top },
          })
          changed = true
        }

        const votes = changed ? await voteRepo.listVotes(session.currentFamilyId) : votesRaw
        const enriched: VoteWithStats[] = []

        for (const v of votes) {
          const ballots = await voteRepo.listBallots(v.id)
          const counts = countByOption(ballots)
          const myBallot = session.userId ? ballots.find((b) => b.userId === session.userId) ?? null : null

          const options: VoteWithStats['options'] = []
          for (const o of v.options) {
            const dish = await dishRepo.getDish(session.currentFamilyId, o.dishId)
            options.push({ ...o, dish, count: counts[o.id] ?? 0 })
          }

          enriched.push({
            id: v.id,
            familyId: v.familyId,
            targetDate: v.targetDate,
            status: v.status,
            deadlineAt: v.deadlineAt,
            createdAt: v.createdAt,
            closedAt: v.closedAt,
            createdByUserId: v.createdByUserId,
            options,
            myBallot,
          })
        }

        this.items = enriched
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async loadVote(voteId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) return null

      this.loading = true
      this.errorMessage = null
      try {
        const before = await voteRepo.getVote(session.currentFamilyId, voteId)
        if (before && before.status === 'OPEN' && isPast(before.deadlineAt)) {
          await voteRepo.closeVote(session.currentFamilyId, voteId)
        }

        const vote = await voteRepo.getVote(session.currentFamilyId, voteId)
        if (!vote) {
          this.active = null
          return null
        }

        const ballots = await voteRepo.listBallots(voteId)
        const counts = countByOption(ballots)
        const myBallot = session.userId ? ballots.find((b) => b.userId === session.userId) ?? null : null

        if (vote.status === 'CLOSED') {
          const existingPlan = await dayRepo.getDayRecord(session.currentFamilyId, vote.targetDate)
          if (existingPlan?.votePlanSourceVoteId !== voteId) {
            const top = pickTopDishIds(vote.options, counts, 3)
            await dayRepo.setPlannedFromVote(session.currentFamilyId, vote.targetDate, { voteId, dishIds: top })
            await notifyAllFamilyMembers(session.currentFamilyId, {
              type: 'VOTE_RESULT_PUBLISHED',
              title: `投票结果已出炉：${vote.targetDate}`,
              payload: { familyId: session.currentFamilyId, voteId: voteId, targetDate: vote.targetDate, topDishIds: top },
            })
          }
        }

        const options: VoteWithStats['options'] = []
        for (const o of vote.options) {
          const dish = await dishRepo.getDish(session.currentFamilyId, o.dishId)
          options.push({ ...o, dish, count: counts[o.id] ?? 0 })
        }

        this.active = {
          id: vote.id,
          familyId: vote.familyId,
          targetDate: vote.targetDate,
          status: vote.status,
          deadlineAt: vote.deadlineAt,
          createdAt: vote.createdAt,
          closedAt: vote.closedAt,
          createdByUserId: vote.createdByUserId,
          options,
          myBallot,
        }

        return this.active
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async createVote(input: { targetDate: ISODate; deadlineAt: string; dishIds: ID[] }) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        const vote = await voteRepo.createVote(session.currentFamilyId, {
          createdByUserId: session.userId,
          targetDate: input.targetDate,
          deadlineAt: input.deadlineAt,
          dishIds: input.dishIds,
        })
        await notifyAllFamilyMembers(session.currentFamilyId, {
          type: 'VOTE_OPENED',
          title: `投票已发起：${input.targetDate}`,
          payload: { familyId: session.currentFamilyId, voteId: vote.id, targetDate: input.targetDate, deadlineAt: input.deadlineAt },
        })

        await this.loadVotes()
        return vote.id
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '创建失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async setBallotOptions(voteId: ID, optionIds: ID[]) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        await voteRepo.setBallotOptions(session.currentFamilyId, voteId, session.userId, optionIds)
        await this.loadVote(voteId)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '投票失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async closeAndGeneratePlan(voteId: ID, optionsCount = 3) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')

      this.loading = true
      this.errorMessage = null
      try {
        const before = await voteRepo.getVote(session.currentFamilyId, voteId)
        const wasOpen = before?.status === 'OPEN'
        const closed = await voteRepo.closeVote(session.currentFamilyId, voteId)
        const ballots = await voteRepo.listBallots(voteId)
        const counts = countByOption(ballots)

        const vote = await voteRepo.getVote(session.currentFamilyId, voteId)
        if (!vote) throw new Error('未找到该投票')

        const top = pickTopDishIds(vote.options, counts, optionsCount)
        await dayRepo.setPlannedFromVote(session.currentFamilyId, vote.targetDate, { voteId: voteId, dishIds: top })

        if (wasOpen) {
          await notifyAllFamilyMembers(session.currentFamilyId, {
            type: 'VOTE_RESULT_PUBLISHED',
            title: `投票结果已出炉：${vote.targetDate}`,
            payload: { familyId: session.currentFamilyId, voteId: voteId, targetDate: vote.targetDate, topDishIds: top },
          })
        }

        await this.loadVote(voteId)
        await this.loadVotes()
        return closed.status
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },
  },
})
