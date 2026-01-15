import type { ID, JoinRequest, JoinRequestStatus } from '../../domain/models'
import { readJson, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function readJoinRequests(familyId: ID): JoinRequest[] {
  const existing = readJson<JoinRequest[]>(STORAGE_KEYS.joinRequests(familyId))
  if (!existing || !Array.isArray(existing)) return []
  return existing.filter((r) => r && typeof r.id === 'string' && typeof r.applicantUserId === 'string') as JoinRequest[]
}

function writeJoinRequests(familyId: ID, items: JoinRequest[]) {
  writeJson(STORAGE_KEYS.joinRequests(familyId), items)
}

export const joinRequestRepo = {
  async createJoinRequest(input: { familyId: ID; applicantUserId: ID; note?: string }): Promise<JoinRequest> {
    const now = new Date().toISOString()
    const request: JoinRequest = {
      id: newId('req'),
      familyId: input.familyId,
      applicantUserId: input.applicantUserId,
      note: input.note?.trim() || undefined,
      status: 'PENDING',
      createdAt: now,
    }

    const items = readJoinRequests(input.familyId)
    items.unshift(request)
    writeJoinRequests(input.familyId, items)
    return request
  },

  async listJoinRequests(familyId: ID, filter?: { status?: JoinRequestStatus }): Promise<JoinRequest[]> {
    const items = readJoinRequests(familyId)
    const status = filter?.status
    if (!status) return items
    return items.filter((r) => r.status === status)
  },

  async setStatus(
    familyId: ID,
    requestId: ID,
    status: Exclude<JoinRequestStatus, 'PENDING'>
  ): Promise<JoinRequest> {
    const items = readJoinRequests(familyId)
    const index = items.findIndex((r) => r.id === requestId)
    if (index < 0) throw new Error('找不到该申请记录')

    const current = items[index]!
    if (current.status !== 'PENDING') return current

    const updated: JoinRequest = {
      ...current,
      status,
      resolvedAt: new Date().toISOString(),
    }
    items[index] = updated
    writeJoinRequests(familyId, items)
    return updated
  },
}
