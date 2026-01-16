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
    // 防止脏数据：同一次投票里 optionIds 重复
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

async function notifyAllFamilyMembers(
  familyId: ID,
  input: { type: 'VOTE_OPENED' | 'VOTE_CLOSED' | 'VOTE_RESULT_PUBLISHED'; title: string; payload: Record<string, unknown> }
): Promise<void> {
  const familyName = (await familyRepo.getFamily(familyId))?.name ?? familyId

  // Enrich payload so notification list can show which family this is for (helps multi-family users).
  const payload = { ...input.payload, familyId, familyName }

  // 统一标题展示：【家庭】xxx（避免多家庭用户分不清）
  const title = input.title.startsWith('【') ? input.title : `【${familyName}】${input.title}`

  const members = await familyRepo.listMembers(familyId)
  const userIds = members.map((m) => m.userId)
  await Promise.all(userIds.map((userId) => notificationRepo.create(userId, { type: input.type, title, payload })))
}

async function assertCanManageVotes(familyId: ID, userId: ID): Promise<void> {
  const families = await familyRepo.listMyFamilies(userId)
  const me = families.find((f) => f.id === familyId) ?? null
  if (!me) throw new Error('你不是该家庭成员')
  if (me.myRole !== 'OWNER' && me.myRole !== 'ADMIN') throw new Error('无权限管理投票（仅 Owner/Admin）')
}

async function assertIsFamilyMember(familyId: ID, userId: ID): Promise<void> {
  const families = await familyRepo.listMyFamilies(userId)
  const me = families.find((f) => f.id === familyId) ?? null
  if (!me) throw new Error('你不是该家庭成员')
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

        // Auto-close is triggered on refresh/entry. Generating the plan is a separate step (Owner/Admin chooses).
        for (const v of votesRaw) {
          if (v.status !== 'OPEN') continue
          if (!isPast(v.deadlineAt)) continue

          await voteRepo.closeVote(session.currentFamilyId, v.id)
          await notifyAllFamilyMembers(session.currentFamilyId, {
            type: 'VOTE_CLOSED',
            title: `投票已截止：${v.targetDate}`,
            payload: { familyId: session.currentFamilyId, voteId: v.id, targetDate: v.targetDate, deadlineAt: v.deadlineAt },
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
          await notifyAllFamilyMembers(session.currentFamilyId, {
            type: 'VOTE_CLOSED',
            title: `投票已截止：${before.targetDate}`,
            payload: { familyId: session.currentFamilyId, voteId: voteId, targetDate: before.targetDate, deadlineAt: before.deadlineAt },
          })
        }

        const vote = await voteRepo.getVote(session.currentFamilyId, voteId)
        if (!vote) {
          this.active = null
          return null
        }

        const ballots = await voteRepo.listBallots(voteId)
        const counts = countByOption(ballots)
        const myBallot = session.userId ? ballots.find((b) => b.userId === session.userId) ?? null : null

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
        // Requirement: any family member can initiate a vote.
        await assertIsFamilyMember(session.currentFamilyId, session.userId)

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

    async closeVote(voteId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        await assertCanManageVotes(session.currentFamilyId, session.userId)

        const before = await voteRepo.getVote(session.currentFamilyId, voteId)
        const wasOpen = before?.status === 'OPEN'
        const closed = await voteRepo.closeVote(session.currentFamilyId, voteId)

        if (wasOpen && before) {
          await notifyAllFamilyMembers(session.currentFamilyId, {
            type: 'VOTE_CLOSED',
            title: `投票已截止：${before.targetDate}`,
            payload: { familyId: session.currentFamilyId, voteId: voteId, targetDate: before.targetDate, deadlineAt: before.deadlineAt },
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

    async deleteVote(voteId: ID) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        await assertCanManageVotes(session.currentFamilyId, session.userId)
        await voteRepo.deleteVote(session.currentFamilyId, voteId)

        if (this.active?.id === voteId) this.active = null
        await this.loadVotes()
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async publishResultAndGeneratePlan(voteId: ID, dishIds: ID[]) {
      const session = useSessionStore()
      if (!session.currentFamilyId) throw new Error('请先选择家庭')
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        await assertCanManageVotes(session.currentFamilyId, session.userId)

        const vote = await voteRepo.getVote(session.currentFamilyId, voteId)
        if (!vote) throw new Error('未找到该投票')
        if (vote.status !== 'CLOSED') throw new Error('投票尚未结束')

        const allowedDishIds = new Set(vote.options.map((o) => o.dishId))
        const picked = [...new Set(dishIds)].filter((id) => allowedDishIds.has(id))
        if (picked.length <= 0) throw new Error('请至少选择 1 个候选菜品')

        await dayRepo.setPlannedFromVote(session.currentFamilyId, vote.targetDate, { voteId: voteId, dishIds: picked })

        await notifyAllFamilyMembers(session.currentFamilyId, {
          type: 'VOTE_RESULT_PUBLISHED',
          title: `投票结果已出炉：${vote.targetDate}`,
          payload: { familyId: session.currentFamilyId, voteId: voteId, targetDate: vote.targetDate, dishIds: picked },
        })

        await this.loadVote(voteId)
        await this.loadVotes()
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },
  },
})

