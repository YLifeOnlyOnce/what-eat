import type { ID, ISODate, ISODateTime, Vote, VoteBallot, VoteOption, VoteStatus } from '../../domain/models'
import { readJson, removeKey, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

type VoteRecord = Vote & { options: VoteOption[] }

type StoredLegacyVoteBallot = {
  id: ID
  voteId: ID
  userId: ID
  optionId: ID
  createdAt: ISODateTime
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((v) => typeof v === 'string') as string[]
}

function normalizeBallot(input: unknown, voteId: ID): VoteBallot | null {
  if (!input || typeof input !== 'object') return null
  const obj = input as Record<string, unknown>

  const id = typeof obj.id === 'string' ? obj.id : null
  const userId = typeof obj.userId === 'string' ? obj.userId : null
  const createdAt = typeof obj.createdAt === 'string' ? obj.createdAt : null
  const storedVoteId = typeof obj.voteId === 'string' ? obj.voteId : null
  if (!id || !userId || !createdAt) return null
  if (!storedVoteId || storedVoteId !== voteId) return null

  const optionIds = toStringArray(obj.optionIds)
  if (optionIds.length > 0) {
    return { id, voteId, userId, optionIds, createdAt }
  }

  const legacyOptionId = typeof obj.optionId === 'string' ? obj.optionId : null
  if (legacyOptionId) {
    return { id, voteId, userId, optionIds: [legacyOptionId], createdAt }
  }

  return { id, voteId, userId, optionIds: [], createdAt }
}

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function readVotes(familyId: ID): VoteRecord[] {
  const existing = readJson<VoteRecord[]>(STORAGE_KEYS.votes(familyId))
  if (!existing || !Array.isArray(existing)) return []
  return existing.filter((v) => v && typeof v.id === 'string' && v.familyId === familyId) as VoteRecord[]
}

function writeVotes(familyId: ID, votes: VoteRecord[]) {
  const sorted = [...votes].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  writeJson(STORAGE_KEYS.votes(familyId), sorted)
}

function readBallots(voteId: ID): VoteBallot[] {
  const existing = readJson<Array<VoteBallot | StoredLegacyVoteBallot | unknown>>(STORAGE_KEYS.voteBallots(voteId))
  if (!existing || !Array.isArray(existing)) return []

  const normalized: VoteBallot[] = []
  for (const raw of existing) {
    const b = normalizeBallot(raw, voteId)
    if (b) normalized.push(b)
  }
  return normalized
}

function writeBallots(voteId: ID, ballots: VoteBallot[]) {
  writeJson(STORAGE_KEYS.voteBallots(voteId), ballots)
}

function isPast(deadlineAt: ISODateTime, now = new Date()): boolean {
  const d = new Date(deadlineAt)
  if (Number.isNaN(d.getTime())) return false
  return d.getTime() <= now.getTime()
}

export const voteRepo = {
  async listVotes(familyId: ID): Promise<VoteRecord[]> {
    return readVotes(familyId)
  },

  async getVote(familyId: ID, voteId: ID): Promise<VoteRecord | null> {
    const votes = readVotes(familyId)
    return votes.find((v) => v.id === voteId) ?? null
  },

  async deleteVote(familyId: ID, voteId: ID): Promise<void> {
    const votes = readVotes(familyId)
    const next = votes.filter((v) => v.id !== voteId)
    if (next.length === votes.length) throw new Error('未找到该投票')
    writeVotes(familyId, next)
    // Ballots are vote-scoped; delete them as well to avoid leaving orphaned storage.
    removeKey(STORAGE_KEYS.voteBallots(voteId))
  },

  async createVote(
    familyId: ID,
    input: {
      createdByUserId: ID
      targetDate: ISODate
      deadlineAt: ISODateTime
      dishIds: ID[]
    }
  ): Promise<VoteRecord> {
    const uniqueDishIds = [...new Set(input.dishIds)].filter(Boolean)
    if (uniqueDishIds.length < 2) throw new Error('候选菜品至少选择 2 个')

    const now = new Date().toISOString()
    const voteId = newId('vote')
    const options: VoteOption[] = uniqueDishIds.map((dishId) => ({
      id: newId('voteOption'),
      voteId,
      dishId,
    }))

    const vote: VoteRecord = {
      id: voteId,
      familyId,
      targetDate: input.targetDate,
      status: 'OPEN',
      deadlineAt: input.deadlineAt,
      createdByUserId: input.createdByUserId,
      createdAt: now,
      options,
    }

    const votes = readVotes(familyId)
    votes.unshift(vote)
    writeVotes(familyId, votes)
    writeBallots(voteId, [])
    return vote
  },

  async setBallotOptions(familyId: ID, voteId: ID, userId: ID, optionIds: ID[]): Promise<VoteBallot | null> {
    const vote = await this.getVote(familyId, voteId)
    if (!vote) throw new Error('未找到该投票')
    if (vote.status !== 'OPEN') throw new Error('投票已结束')

    const validOptionIds = new Set(vote.options.map((o) => o.id))
    const picked = [...new Set(optionIds)].filter((id) => validOptionIds.has(id))
    const validOption = optionIds.length === 0 || picked.length > 0
    if (!validOption) throw new Error('无效的候选项')

    const now = new Date().toISOString()
    const ballots = readBallots(voteId)
    const existingIndex = ballots.findIndex((b) => b.userId === userId)
    const existing = existingIndex >= 0 ? ballots[existingIndex] : null
    if (picked.length === 0) {
      const next = ballots.filter((b) => b.userId !== userId)
      writeBallots(voteId, next)
      return null
    }

    const ballot: VoteBallot = {
      id: existing?.id ?? newId('voteBallot'),
      voteId,
      userId,
      optionIds: picked,
      createdAt: now,
    }

    if (existingIndex >= 0) ballots[existingIndex] = ballot
    else ballots.push(ballot)

    writeBallots(voteId, ballots)
    return ballot
  },

  async listBallots(voteId: ID): Promise<VoteBallot[]> {
    return readBallots(voteId)
  },

  async closeVote(familyId: ID, voteId: ID): Promise<VoteRecord> {
    const votes = readVotes(familyId)
    const index = votes.findIndex((v) => v.id === voteId)
    if (index < 0) throw new Error('未找到该投票')

    const current = votes[index]!
    if (current.status === 'CLOSED') return current

    const now = new Date().toISOString()
    const updated: VoteRecord = {
      ...current,
      status: 'CLOSED',
      closedAt: now,
    }

    votes[index] = updated
    writeVotes(familyId, votes)
    return updated
  },

  async autoCloseIfNeeded(familyId: ID, voteId: ID, now = new Date()): Promise<VoteStatus> {
    const vote = await this.getVote(familyId, voteId)
    if (!vote) return 'CLOSED'
    if (vote.status === 'CLOSED') return 'CLOSED'
    if (!isPast(vote.deadlineAt, now)) return 'OPEN'
    const closed = await this.closeVote(familyId, voteId)
    return closed.status
  },
}
