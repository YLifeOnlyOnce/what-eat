<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import { useUserLabel } from '../composables/useUserLabel'
import type { Notification } from '../domain/models'
import { useFamilyStore } from '../stores/family'
import { useMemberAliasStore } from '../stores/memberAliases'
import { useNotificationStore } from '../stores/notifications'
import { useSessionStore } from '../stores/session'

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const aliases = useMemberAliasStore()
const notifications = useNotificationStore()
const { label: userLabel, ensureLoaded: ensureUserLabelsLoaded } = useUserLabel()

const hasUnread = computed(() => notifications.unreadCount > 0)
const readCount = computed(() => notifications.items.filter((n) => !!n.readAt).length)

function familyDisplayName(n: Notification): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>
  const familyId = (payload.familyId as string | undefined) ?? null
  if (!familyId) return null

  const fromPayload = (payload.familyName as string | undefined) ?? null
  if (fromPayload) return fromPayload

  const match = families.myFamilies.find((f) => f.id === familyId) ?? null
  return match?.name ?? familyId
}

function dishCreatedByUserId(n: Notification): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>
  return (payload.createdByUserId as string | undefined) ?? null
}

function dishCreatedByDisplayName(n: Notification): string | null {
  const userId = dishCreatedByUserId(n)
  if (!userId) return null

  const payload = (n.payload ?? {}) as Record<string, unknown>
  const familyId = (payload.familyId as string | undefined) ?? null
  return userLabel(userId, { familyId })
}

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    // Needed to render richer notification content such as "which family this belongs to".
    await families.loadMyFamilies()
    // Preload aliases for all my families so notification content can show names instead of raw userId.
    await Promise.all(families.myFamilies.map((f) => aliases.loadAliases(f.id)))
    await notifications.loadNotifications('ALL')

    // Best-effort: preload global display names for users referenced in notifications (so we can fall back to it).
    const userIds: string[] = []
    for (const n of notifications.items) {
      if (n.type !== 'DISH_CREATED') continue
      const payload = (n.payload ?? {}) as Record<string, unknown>
      const createdByUserId = payload.createdByUserId
      if (typeof createdByUserId === 'string' && createdByUserId) userIds.push(createdByUserId)
    }
    if (userIds.length > 0) {
      // Global-only preload: we only need displayName fallback here.
      await ensureUserLabelsLoaded(userIds, null)
    }
  },
  { immediate: true }
)

async function onOpen(id: string) {
  const n = notifications.items.find((x) => x.id === id)
  await notifications.markAsRead(id)

  if (!n) return

  const payload = (n.payload ?? {}) as Record<string, unknown>
  const familyId = (payload.familyId as string | undefined) ?? null
  const voteId = (payload.voteId as string | undefined) ?? null
  const dishId = (payload.dishId as string | undefined) ?? null
  const targetDate = (payload.targetDate as string | undefined) ?? null

  if (familyId && familyId !== session.currentFamilyId) {
    await session.switchFamily(familyId)
  }
  if (familyId) {
    await aliases.loadAliases(familyId)
  }

  if (n.type === 'DISH_CREATED' && dishId) {
    router.push(`/dishes/${dishId}`)
    return
  }

  if ((n.type === 'VOTE_OPENED' || n.type === 'VOTE_CLOSED') && voteId) {
    router.push(`/votes/${voteId}`)
    return
  }

  if (n.type === 'VOTE_RESULT_PUBLISHED') {
    if (targetDate) {
      router.push(`/calendar/${targetDate}`)
      return
    }
    if (voteId) {
      router.push(`/votes/${voteId}`)
      return
    }
  }

  if (n.type === 'FAMILY_JOIN_REQUEST_APPROVED') {
    router.push('/calendar')
    return
  }

  if (n.type === 'FAMILY_JOIN_REQUEST_CREATED' || n.type === 'FAMILY_JOIN_REQUEST_REJECTED') {
    if (familyId) {
      router.push(`/family/${familyId}`)
    }
  }
}

async function onDelete(id: string) {
  if (notifications.loading) return
  const ok = window.confirm('确认删除这条通知吗？（仅对你自己生效）')
  if (!ok) return
  await notifications.deleteNotification(id)
}

// Keep handler for future per-notification delete UI (e.g. swipe actions).
// Referencing it avoids vue-tsc TS6133 when the delete button is hidden in the template.
void onDelete

async function onDeleteAllRead() {
  if (notifications.loading) return
  if (readCount.value <= 0) return
  const ok = window.confirm(`确认删除全部已读通知吗？（将删除 ${readCount.value} 条，仅对你自己生效）`)
  if (!ok) return
  await notifications.deleteAllRead()
}
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="title">通知</div>
      <div class="sub">v0.1 仅站内通知：加入家庭、投票、菜品上新等。</div>
    </header>

    <AppCard title="站内通知" :subtitle="hasUnread ? `未读：${notifications.unreadCount}` : '暂无未读'">
      <EmptyState v-if="!session.initialized" title="加载中" description="初始化会话中…" />

      <div v-else-if="notifications.errorMessage" class="placeholder">{{ notifications.errorMessage }}</div>

      <EmptyState v-else-if="notifications.items.length === 0" title="暂无通知" description="后续会继续补充通知类型与更丰富的内容展示。" />

      <div v-else class="list">
        <div class="tools">
          <button class="headerBtn" type="button" :disabled="notifications.loading || readCount <= 0" @click="onDeleteAllRead">
            删除已读({{ readCount }})
          </button>
        </div>
        <button
          v-for="n in notifications.items"
          :key="n.id"
          class="item"
          type="button"
          :class="{ unread: !n.readAt }"
          @click="onOpen(n.id)"
        >
        <!-- 不需要单独提供删除按钮，只提供一个整体删除已读即可 -->
        <!-- <span class="itemDelete" @click.stop="onDelete(n.id)">删除</span> -->
          <div class="row">
            <div class="itemTitle">{{ n.title }}</div>
            <div class="badge" v-if="!n.readAt">未读</div>
          </div>
          <div v-if="familyDisplayName(n)" class="meta">家庭：{{ familyDisplayName(n) }}</div>
          <div v-if="n.type === 'DISH_CREATED' && dishCreatedByDisplayName(n)" class="meta">上新人：{{ dishCreatedByDisplayName(n) }}</div>
          <div class="time">{{ n.createdAt }}</div>
        </button>
      </div>
    </AppCard>
  </div>
</template>

<style scoped>
.page {
  display: grid;
  gap: 12px;
}

.top {
  display: grid;
  gap: 6px;
}

.title {
  font-size: 22px;
  font-weight: 750;
  color: var(--text-1);
}

.sub {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.tools {
  display: flex;
  justify-content: flex-end;
}

.headerBtn {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-size: 12px;
  font-weight: 700;
}

.headerBtn:disabled {
  opacity: 0.55;
}

.list {
  display: grid;
  gap: 10px;
}

.item {
  text-align: left;
  position: relative;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.72);
  padding: 12px;
}

.item.unread {
  background: var(--brand-soft);
  border-color: rgba(255, 106, 61, 0.35);
}

.itemDelete {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 1;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid rgba(180, 35, 24, 0.25);
  background: rgba(180, 35, 24, 0.06);
  color: rgba(180, 35, 24, 0.95);
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.itemTitle {
  font-weight: 750;
  color: var(--text-1);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.badge {
  flex: 0 0 auto;
  font-size: 12px;
  font-weight: 750;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 59, 48, 0.1);
  border: 1px solid rgba(255, 59, 48, 0.25);
  color: rgba(124, 16, 12, 0.95);
}

.time {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-2);
}

.meta {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-2);
}
</style>
