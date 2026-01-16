import type { DishRating, ID, ISODate, StarRating } from '../../domain/models'
import { readJson, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function isISODate(value: unknown): value is ISODate {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function normalizeComment(input: string | undefined): string | undefined {
  const value = input?.trim()
  if (!value) return undefined
  if (value.length > 200) return value.slice(0, 200)
  return value
}

function clampStars(stars: number): StarRating {
  if (stars <= 1) return 1
  if (stars === 2) return 2
  if (stars === 3) return 3
  if (stars === 4) return 4
  return 5
}

function readRatings(familyId: ID): DishRating[] {
  const existing = readJson<DishRating[]>(STORAGE_KEYS.dishRatings(familyId))
  if (!existing || !Array.isArray(existing)) return []

  return existing
    .filter(
      (r) =>
        r &&
        typeof r.id === 'string' &&
        r.familyId === familyId &&
        typeof r.dishId === 'string' &&
        typeof r.userId === 'string' &&
        typeof r.dayDishId === 'string' &&
        isISODate((r as any).date) &&
        typeof r.stars === 'number' &&
        r.stars >= 1 &&
        r.stars <= 5
    ) as DishRating[]
}

function writeRatings(familyId: ID, items: DishRating[]) {
  const sorted = [...items].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  writeJson(STORAGE_KEYS.dishRatings(familyId), sorted)
}

export const dishRatingRepo = {
  async listAllRatings(familyId: ID): Promise<DishRating[]> {
    return readRatings(familyId)
  },

  async listDishRatings(familyId: ID, dishId: ID): Promise<DishRating[]> {
    const items = readRatings(familyId)
    return items.filter((r) => r.dishId === dishId)
  },

  async listRatingsByDayDishId(familyId: ID, dayDishId: ID): Promise<DishRating[]> {
    const items = readRatings(familyId)
    return items.filter((r) => r.dayDishId === dayDishId)
  },

  async getMyCookedDishRating(familyId: ID, dayDishId: ID, userId: ID): Promise<DishRating | null> {
    const items = readRatings(familyId)
    return items.find((r) => r.dayDishId === dayDishId && r.userId === userId) ?? null
  },

  async setMyCookedDishRating(
    familyId: ID,
    input: { dishId: ID; dayDishId: ID; date: ISODate; userId: ID; stars: number; comment?: string }
  ): Promise<DishRating> {
    const dishId = input.dishId
    const userId = input.userId
    const dayDishId = input.dayDishId

    const items = readRatings(familyId)
    // 一次 cooked + 一个人 => 一条评分记录（可重复修改，以最后一次为准）。
    const index = items.findIndex((r) => r.dayDishId === dayDishId && r.userId === userId)
    const now = new Date().toISOString()

    if (index >= 0) {
      const current = items[index]!
      const updated: DishRating = {
        ...current,
        dishId,
        dayDishId,
        date: input.date,
        stars: clampStars(input.stars),
        comment: normalizeComment(input.comment),
        updatedAt: now,
      }
      items[index] = updated
      writeRatings(familyId, items)
      return updated
    }

    const created: DishRating = {
      id: newId('dishRating'),
      familyId,
      dishId,
      userId,
      dayDishId,
      date: input.date,
      stars: clampStars(input.stars),
      comment: normalizeComment(input.comment),
      createdAt: now,
      updatedAt: now,
    }

    items.unshift(created)
    writeRatings(familyId, items)
    return created
  },

  async removeMyCookedDishRating(familyId: ID, dayDishId: ID, userId: ID): Promise<void> {
    const items = readRatings(familyId)
    const next = items.filter((r) => !(r.dayDishId === dayDishId && r.userId === userId))
    writeRatings(familyId, next)
  },

  async removeRatingsByDayDishId(familyId: ID, dayDishId: ID): Promise<void> {
    const items = readRatings(familyId)
    const next = items.filter((r) => r.dayDishId !== dayDishId)
    writeRatings(familyId, next)
  },
}
