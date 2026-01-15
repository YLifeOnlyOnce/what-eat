import type { DayDish, DayDishSource, DayRecord, ID, ISODate } from '../../domain/models'
import { STORAGE_KEYS } from '../storage/constants'
import { readJson, writeJson } from '../storage/storage'

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function toYearMonthFromISODate(date: ISODate): string {
  return date.slice(0, 7)
}

function readMonth(familyId: ID, yyyyMm: string): DayRecord[] {
  const existing = readJson<DayRecord[]>(STORAGE_KEYS.days(familyId, yyyyMm))
  if (!existing || !Array.isArray(existing)) return []

  return existing.filter((r) => r && typeof r.id === 'string' && typeof r.date === 'string' && r.familyId === familyId) as DayRecord[]
}

function writeMonth(familyId: ID, yyyyMm: string, items: DayRecord[]): void {
  const sorted = [...items].sort((a, b) => (a.date > b.date ? 1 : -1))
  writeJson(STORAGE_KEYS.days(familyId, yyyyMm), sorted)
}

function upsertRecordInMonth(items: DayRecord[], record: DayRecord): DayRecord[] {
  const index = items.findIndex((r) => r.date === record.date)
  if (index >= 0) {
    const next = [...items]
    next[index] = record
    return next
  }
  return [...items, record]
}

function removeRecordFromMonth(items: DayRecord[], date: ISODate): DayRecord[] {
  return items.filter((r) => r.date !== date)
}

function ensureDayRecord(familyId: ID, date: ISODate): { yyyyMm: string; record: DayRecord; monthRecords: DayRecord[] } {
  const yyyyMm = toYearMonthFromISODate(date)
  const monthRecords = readMonth(familyId, yyyyMm)
  const existing = monthRecords.find((r) => r.date === date) ?? null

  if (existing) return { yyyyMm, record: existing, monthRecords }

  const now = new Date().toISOString()
  const record: DayRecord = {
    id: newId('day'),
    familyId,
    date,
    planned: [],
    cooked: [],
    createdAt: now,
    updatedAt: now,
  }

  return { yyyyMm, record, monthRecords }
}

function cleanIfEmpty(record: DayRecord): DayRecord | null {
  const hasAnything =
    (record.planned && record.planned.length > 0) ||
    (record.cooked && record.cooked.length > 0) ||
    !!record.notes?.trim() ||
    !!record.votePlanSourceVoteId ||
    !!record.votePlanAdjusted
  return hasAnything ? record : null
}

export const dayRepo = {
  async getMonthRecords(familyId: ID, yyyyMm: string): Promise<DayRecord[]> {
    return readMonth(familyId, yyyyMm)
  },

  async getDayRecord(familyId: ID, date: ISODate): Promise<DayRecord | null> {
    const yyyyMm = toYearMonthFromISODate(date)
    const monthRecords = readMonth(familyId, yyyyMm)
    return monthRecords.find((r) => r.date === date) ?? null
  },

  async addPlannedDish(
    familyId: ID,
    date: ISODate,
    input: { dishId: ID; source?: DayDishSource; sourceVoteId?: ID }
  ): Promise<DayRecord> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)

    const now = new Date().toISOString()
    const dayDish: DayDish = {
      id: newId('dayDish'),
      dishId: input.dishId,
      type: 'PLANNED',
      source: input.source ?? 'MANUAL',
      sourceVoteId: input.sourceVoteId,
      createdAt: now,
    }

    const hasVotePlanContext = !!record.votePlanSourceVoteId || record.planned.some((d) => d.source === 'VOTE')
    const votePlanAdjusted = record.votePlanAdjusted || (hasVotePlanContext && dayDish.source === 'MANUAL')

    const updated: DayRecord = {
      ...record,
      planned: [...record.planned, dayDish],
      votePlanAdjusted: votePlanAdjusted || undefined,
      updatedAt: now,
    }

    const nextMonth = upsertRecordInMonth(monthRecords, updated)
    writeMonth(familyId, yyyyMm, nextMonth)
    return updated
  },

  async removePlannedDish(familyId: ID, date: ISODate, dayDishId: ID): Promise<DayRecord | null> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)
    const now = new Date().toISOString()

    const nextPlanned = record.planned.filter((d) => d.id !== dayDishId)
    const removedSomething = nextPlanned.length !== record.planned.length
    if (!removedSomething) return record

    const updated: DayRecord = {
      ...record,
      planned: nextPlanned,
      votePlanAdjusted: record.votePlanAdjusted || record.votePlanSourceVoteId || record.planned.some((d) => d.source === 'VOTE') ? true : undefined,
      updatedAt: now,
    }

    const cleaned = cleanIfEmpty(updated)
    const nextMonth = cleaned ? upsertRecordInMonth(monthRecords, cleaned) : removeRecordFromMonth(monthRecords, date)
    writeMonth(familyId, yyyyMm, nextMonth)
    return cleaned
  },

  async addCookedDish(familyId: ID, date: ISODate, input: { dishId: ID; cookedByUserIds?: ID[] }): Promise<DayRecord> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)

    const now = new Date().toISOString()
    const dayDish: DayDish = {
      id: newId('dayDish'),
      dishId: input.dishId,
      type: 'COOKED',
      cookedByUserIds: input.cookedByUserIds ?? [],
      createdAt: now,
    }

    const updated: DayRecord = {
      ...record,
      cooked: [...record.cooked, dayDish],
      updatedAt: now,
    }

    const nextMonth = upsertRecordInMonth(monthRecords, updated)
    writeMonth(familyId, yyyyMm, nextMonth)
    return updated
  },

  async removeCookedDish(familyId: ID, date: ISODate, dayDishId: ID): Promise<DayRecord | null> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)
    const now = new Date().toISOString()

    const nextCooked = record.cooked.filter((d) => d.id !== dayDishId)
    const removedSomething = nextCooked.length !== record.cooked.length
    if (!removedSomething) return record

    const updated: DayRecord = {
      ...record,
      cooked: nextCooked,
      updatedAt: now,
    }

    const cleaned = cleanIfEmpty(updated)
    const nextMonth = cleaned ? upsertRecordInMonth(monthRecords, cleaned) : removeRecordFromMonth(monthRecords, date)
    writeMonth(familyId, yyyyMm, nextMonth)
    return cleaned
  },

  async setCookedByUserIds(familyId: ID, date: ISODate, dayDishId: ID, cookedByUserIds: ID[]): Promise<DayRecord> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)
    const now = new Date().toISOString()

    const cooked = record.cooked.map((d) => (d.id === dayDishId ? { ...d, cookedByUserIds } : d))
    const updated: DayRecord = { ...record, cooked, updatedAt: now }
    const nextMonth = upsertRecordInMonth(monthRecords, updated)
    writeMonth(familyId, yyyyMm, nextMonth)
    return updated
  },

  async movePlannedToCooked(
    familyId: ID,
    date: ISODate,
    plannedDayDishId: ID,
    cookedByUserIds: ID[] = []
  ): Promise<DayRecord> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)
    const now = new Date().toISOString()

    const planned = record.planned
    const picked = planned.find((d) => d.id === plannedDayDishId) ?? null
    if (!picked) return record

    const nextPlanned = planned.filter((d) => d.id !== plannedDayDishId)
    const cookedDish: DayDish = {
      id: newId('dayDish'),
      dishId: picked.dishId,
      type: 'COOKED',
      cookedByUserIds,
      createdAt: now,
    }

    const updated: DayRecord = {
      ...record,
      planned: nextPlanned,
      cooked: [...record.cooked, cookedDish],
      votePlanAdjusted: record.votePlanAdjusted || record.votePlanSourceVoteId || picked.source === 'VOTE' ? true : record.votePlanAdjusted,
      updatedAt: now,
    }

    const cleaned = cleanIfEmpty(updated)
    const nextMonth = cleaned ? upsertRecordInMonth(monthRecords, cleaned) : removeRecordFromMonth(monthRecords, date)
    writeMonth(familyId, yyyyMm, nextMonth)
    return cleaned ?? record
  },

  async setPlannedFromVote(familyId: ID, date: ISODate, input: { voteId: ID; dishIds: ID[] }): Promise<DayRecord> {
    const { yyyyMm, record, monthRecords } = ensureDayRecord(familyId, date)
    const now = new Date().toISOString()

    const planned: DayDish[] = input.dishIds.map((dishId) => ({
      id: newId('dayDish'),
      dishId,
      type: 'PLANNED',
      source: 'VOTE',
      sourceVoteId: input.voteId,
      createdAt: now,
    }))

    const updated: DayRecord = {
      ...record,
      planned,
      votePlanSourceVoteId: input.voteId,
      votePlanGeneratedAt: now,
      votePlanAdjusted: undefined,
      updatedAt: now,
    }

    const nextMonth = upsertRecordInMonth(monthRecords, updated)
    writeMonth(familyId, yyyyMm, nextMonth)
    return updated
  },
}
