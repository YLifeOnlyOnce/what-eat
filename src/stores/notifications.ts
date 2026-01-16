import { defineStore } from 'pinia'

import type { ID, Notification } from '../domain/models'
import { notificationRepo } from '../services/repositories/notificationRepo'
import { useSessionStore } from './session'

export const useNotificationStore = defineStore('notifications', {
  state: () => ({
    loading: false,
    errorMessage: null as string | null,
    items: [] as Notification[],
    unreadCount: 0,
  }),

  actions: {
    async reloadAll() {
      const session = useSessionStore()
      if (!session.userId) return
      this.items = await notificationRepo.listNotifications(session.userId, { status: 'ALL' })
      this.unreadCount = await notificationRepo.getUnreadCount(session.userId)
    },

    async loadNotifications(status?: 'UNREAD' | 'ALL') {
      const session = useSessionStore()
      if (!session.userId) return

      this.loading = true
      this.errorMessage = null
      try {
        this.items = await notificationRepo.listNotifications(session.userId, { status: status ?? 'ALL' })
        this.unreadCount = await notificationRepo.getUnreadCount(session.userId)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async refreshUnreadCount() {
      const session = useSessionStore()
      if (!session.userId) return
      this.unreadCount = await notificationRepo.getUnreadCount(session.userId)
    },

    async markAsRead(notificationId: ID) {
      const session = useSessionStore()
      if (!session.userId) return
      await notificationRepo.markAsRead(session.userId, notificationId)
      await this.loadNotifications('ALL')
    },

    async deleteNotification(notificationId: ID) {
      const session = useSessionStore()
      if (!session.userId) return

      this.loading = true
      this.errorMessage = null
      try {
        await notificationRepo.deleteNotification(session.userId, notificationId)
        await this.reloadAll()
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async deleteAllRead() {
      const session = useSessionStore()
      if (!session.userId) return

      this.loading = true
      this.errorMessage = null
      try {
        await notificationRepo.deleteAllRead(session.userId)
        await this.reloadAll()
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '操作失败'
        throw error
      } finally {
        this.loading = false
      }
    },
  },
})
