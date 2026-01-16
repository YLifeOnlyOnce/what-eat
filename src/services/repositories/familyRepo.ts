import type { Family, FamilyMember, FamilyRole, FamilySummary, ID } from '../../domain/models'
import { readJson, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

type FamiliesByUserV1 = {
  familyIds: ID[]
}

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function readFamiliesByUser(userId: ID): FamiliesByUserV1 {
  const existing = readJson<FamiliesByUserV1>(STORAGE_KEYS.familiesByUser(userId))
  if (!existing || !Array.isArray(existing.familyIds)) return { familyIds: [] }
  return { familyIds: existing.familyIds.filter((x) => typeof x === 'string') }
}

function writeFamiliesByUser(userId: ID, value: FamiliesByUserV1): void {
  writeJson(STORAGE_KEYS.familiesByUser(userId), value)
}

function readMembers(familyId: ID): FamilyMember[] {
  const existing = readJson<FamilyMember[]>(STORAGE_KEYS.members(familyId))
  if (!existing || !Array.isArray(existing)) return []
  return existing.filter((m) => m && typeof m.userId === 'string' && typeof m.role === 'string') as FamilyMember[]
}

function writeMembers(familyId: ID, members: FamilyMember[]): void {
  writeJson(STORAGE_KEYS.members(familyId), members)
}

function readFamily(familyId: ID): Family | null {
  const existing = readJson<Family>(STORAGE_KEYS.family(familyId))
  if (!existing || typeof existing.id !== 'string' || typeof existing.name !== 'string') return null
  return existing
}

function writeFamily(family: Family): void {
  writeJson(STORAGE_KEYS.family(family.id), family)
}

function getMyRole(members: FamilyMember[], userId: ID): FamilyRole | null {
  const match = members.find((m) => m.userId === userId)
  if (!match) return null
  return match.role
}

export const familyRepo = {
  async listMyFamilies(userId: ID): Promise<FamilySummary[]> {
    const { familyIds } = readFamiliesByUser(userId)

    const summaries: FamilySummary[] = []
    for (const familyId of familyIds) {
      const family = readFamily(familyId)
      if (!family) continue

      const members = readMembers(familyId)
      const myRole = getMyRole(members, userId)
      if (!myRole) continue

      summaries.push({
        id: family.id,
        name: family.name,
        myRole,
        memberCount: members.length,
      })
    }

    return summaries
  },

  async createFamily(userId: ID, input: { name: string }): Promise<{ family: Family; myRole: 'OWNER' }> {
    const name = input.name.trim()
    if (!name) throw new Error('家庭名称不能为空')

    const familyId = newId('fam')
    const now = new Date().toISOString()

    const family: Family = {
      id: familyId,
      name,
      createdAt: now,
      ownerUserId: userId,
    }
    writeFamily(family)

    const members: FamilyMember[] = [
      {
        familyId,
        userId,
        role: 'OWNER',
        joinedAt: now,
      },
    ]
    writeMembers(familyId, members)

    const familiesByUser = readFamiliesByUser(userId)
    if (!familiesByUser.familyIds.includes(familyId)) {
      familiesByUser.familyIds.unshift(familyId)
      writeFamiliesByUser(userId, familiesByUser)
    }

    return { family, myRole: 'OWNER' }
  },

  async getFamily(familyId: ID): Promise<Family | null> {
    return readFamily(familyId)
  },

  async listMembers(familyId: ID): Promise<FamilyMember[]> {
    return readMembers(familyId)
  },

  async addFamilyToUser(userId: ID, familyId: ID): Promise<void> {
    const familiesByUser = readFamiliesByUser(userId)
    if (!familiesByUser.familyIds.includes(familyId)) {
      familiesByUser.familyIds.unshift(familyId)
      writeFamiliesByUser(userId, familiesByUser)
    }
  },

  async removeFamilyFromUser(userId: ID, familyId: ID): Promise<void> {
    const familiesByUser = readFamiliesByUser(userId)
    const next = familiesByUser.familyIds.filter((id) => id !== familyId)
    writeFamiliesByUser(userId, { familyIds: next })
  },

  async addMember(familyId: ID, userId: ID, role: FamilyRole): Promise<void> {
    const members = readMembers(familyId)
    if (members.some((m) => m.userId === userId)) return

    members.push({
      familyId,
      userId,
      role,
      joinedAt: new Date().toISOString(),
    })
    writeMembers(familyId, members)
  },

  async removeMember(familyId: ID, userId: ID): Promise<void> {
    const members = readMembers(familyId)
    const next = members.filter((m) => m.userId !== userId)
    writeMembers(familyId, next)
  },
}
