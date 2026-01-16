import type { ID, Notification, NotificationType } from '../../domain/models'
import { readJson, writeJson } from '../storage/storage'
import { STORAGE_KEYS } from '../storage/constants'

function newId(prefix: string): ID {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function readNotifications(userId: ID): Notification[] {
  const existing = readJson<Notification[]>(STORAGE_KEYS.notifications(userId))
  if (!existing || !Array.isArray(existing)) return []
  const filtered = existing.filter((n) => n && typeof n.id === 'string' && typeof n.title === 'string') as Array<
    Notification & { deletedAt?: unknown }
  >
  // Backward-compatible normalization: older data might not have deletedAt.
  return filtered.map((n) => ({
    ...n,
    deletedAt: typeof n.deletedAt === 'string' ? n.deletedAt : null,
  }))
}

function writeNotifications(userId: ID, items: Notification[]): void {
  writeJson(STORAGE_KEYS.notifications(userId), items)
}

export const notificationRepo = {
  async listNotifications(userId: ID, query?: { status?: 'UNREAD' | 'ALL' }): Promise<Notification[]> {
    const items = readNotifications(userId).filter((n) => !n.deletedAt)
    const status = query?.status ?? 'ALL'
    const filtered = status === 'UNREAD' ? items.filter((n) => !n.readAt) : items
    return filtered.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  },

  async getUnreadCount(userId: ID): Promise<number> {
    return readNotifications(userId).filter((n) => !n.deletedAt && !n.readAt).length
  },

  async markAsRead(userId: ID, notificationId: ID): Promise<void> {
    const items = readNotifications(userId)
    const next = items.map((n) => {
      if (n.id !== notificationId) return n
      if (n.deletedAt) return n
      if (n.readAt) return n
      return { ...n, readAt: new Date().toISOString() }
    })
    writeNotifications(userId, next)
  },

  async deleteNotification(userId: ID, notificationId: ID): Promise<void> {
    const items = readNotifications(userId)
    const now = new Date().toISOString()
    const next = items.map((n) => {
      if (n.id !== notificationId) return n
      if (n.deletedAt) return n
      return { ...n, deletedAt: now }
    })
    writeNotifications(userId, next)
  },

  async deleteAllRead(userId: ID): Promise<void> {
    const items = readNotifications(userId)
    const now = new Date().toISOString()
    const next = items.map((n) => {
      if (n.deletedAt) return n
      if (!n.readAt) return n
      return { ...n, deletedAt: now }
    })
    writeNotifications(userId, next)
  },

  async create(userId: ID, input: { type: NotificationType; title: string; payload: Record<string, unknown> }) {
    const now = new Date().toISOString()
    const notification: Notification = {
      id: newId('n'),
      userId,
      type: input.type,
      title: input.title,
      createdAt: now,
      readAt: null,
      deletedAt: null,
      payload: input.payload,
    }

    const items = readNotifications(userId)
    items.unshift(notification)
    writeNotifications(userId, items)
    return notification
  },
}
