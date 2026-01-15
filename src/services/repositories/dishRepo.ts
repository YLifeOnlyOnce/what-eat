import type { Dish, DishCategory, DishStatus, ID } from '../../domain/models'
import { readJson, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function normalizeTag(tag: string): string | null {
  const value = tag.trim()
  if (!value) return null
  if (value.length > 12) return value.slice(0, 12)
  return value
}

function readDishes(familyId: ID): Dish[] {
  const existing = readJson<Dish[]>(STORAGE_KEYS.dishes(familyId))
  if (!existing || !Array.isArray(existing)) return []

  return existing.filter((dish) => dish && typeof dish.id === 'string' && typeof dish.name === 'string') as Dish[]
}

function writeDishes(familyId: ID, items: Dish[]): void {
  writeJson(STORAGE_KEYS.dishes(familyId), items)
}

export const dishRepo = {
  async listDishes(
    familyId: ID,
    query?: { status?: DishStatus; keyword?: string; category?: DishCategory }
  ): Promise<Dish[]> {
    const status = query?.status ?? 'ACTIVE'
    const keyword = query?.keyword?.trim() ?? ''
    const category = query?.category

    let items = readDishes(familyId)

    items = items.filter((dish) => dish.familyId === familyId)

    if (status) items = items.filter((dish) => dish.status === status)
    if (category) items = items.filter((dish) => dish.category === category)
    if (keyword) items = items.filter((dish) => dish.name.toLowerCase().includes(keyword.toLowerCase()))

    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  },

  async listAllDishes(
    familyId: ID,
    query?: { keyword?: string; category?: DishCategory }
  ): Promise<Dish[]> {
    const keyword = query?.keyword?.trim() ?? ''
    const category = query?.category

    let items = readDishes(familyId)
    items = items.filter((dish) => dish.familyId === familyId)

    if (category) items = items.filter((dish) => dish.category === category)
    if (keyword) items = items.filter((dish) => dish.name.toLowerCase().includes(keyword.toLowerCase()))

    return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  },

  async getDish(familyId: ID, dishId: ID): Promise<Dish | null> {
    const items = readDishes(familyId)
    return items.find((dish) => dish.id === dishId && dish.familyId === familyId) ?? null
  },

  async createDish(
    familyId: ID,
    input: {
      name: string
      category: DishCategory
      estimatedCostYuan?: number
      caloriesKcal?: number
      tags?: string[]
      imageUrl?: string
    }
  ): Promise<Dish> {
    const name = input.name.trim()
    if (!name) throw new Error('菜品名称不能为空')

    const now = new Date().toISOString()
    const dish: Dish = {
      id: newId('dish'),
      familyId,
      name,
      category: input.category,
      status: 'ACTIVE',
      createdAt: now,
      estimatedCostYuan: input.estimatedCostYuan,
      caloriesKcal: input.caloriesKcal,
      tags: input.tags?.map(normalizeTag).filter((x): x is string => !!x) ?? [],
      imageUrl: input.imageUrl,
    }

    const items = readDishes(familyId)
    items.unshift(dish)
    writeDishes(familyId, items)
    return dish
  },

  async updateDish(
    familyId: ID,
    dishId: ID,
    patch: Partial<{
      name: string
      category: DishCategory
      estimatedCostYuan: number
      caloriesKcal: number
      tags: string[]
      imageUrl: string
    }>
  ): Promise<Dish> {
    const items = readDishes(familyId)
    const index = items.findIndex((dish) => dish.id === dishId && dish.familyId === familyId)
    if (index < 0) throw new Error('找不到该菜品')

    const current = items[index]!
    const nextName = patch.name !== undefined ? patch.name.trim() : current.name
    if (!nextName) throw new Error('菜品名称不能为空')

    const updated: Dish = {
      ...current,
      name: nextName,
      category: patch.category ?? current.category,
      estimatedCostYuan: patch.estimatedCostYuan ?? current.estimatedCostYuan,
      caloriesKcal: patch.caloriesKcal ?? current.caloriesKcal,
      tags: patch.tags ? patch.tags.map(normalizeTag).filter((x): x is string => !!x) : current.tags,
      imageUrl: patch.imageUrl ?? current.imageUrl,
    }

    items[index] = updated
    writeDishes(familyId, items)
    return updated
  },

  async archiveDish(familyId: ID, dishId: ID): Promise<Dish> {
    const items = readDishes(familyId)
    const index = items.findIndex((dish) => dish.id === dishId && dish.familyId === familyId)
    if (index < 0) throw new Error('找不到该菜品')

    const current = items[index]!
    if (current.status === 'ARCHIVED') return current

    const updated: Dish = {
      ...current,
      status: 'ARCHIVED',
      archivedAt: new Date().toISOString(),
    }
    items[index] = updated
    writeDishes(familyId, items)
    return updated
  },

  async activateDish(familyId: ID, dishId: ID): Promise<Dish> {
    const items = readDishes(familyId)
    const index = items.findIndex((dish) => dish.id === dishId && dish.familyId === familyId)
    if (index < 0) throw new Error('找不到该菜品')

    const current = items[index]!
    if (current.status === 'ACTIVE') return current

    const updated: Dish = {
      ...current,
      status: 'ACTIVE',
      archivedAt: undefined,
    }
    items[index] = updated
    writeDishes(familyId, items)
    return updated
  },
}
