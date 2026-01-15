<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import { useNotificationStore } from '../stores/notifications'
import { useSessionStore } from '../stores/session'

const router = useRouter()
const session = useSessionStore()
const notifications = useNotificationStore()

const hasUnread = computed(() => notifications.unreadCount > 0)

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    await notifications.loadNotifications('ALL')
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
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="title">通知</div>
      <div class="sub">v0.1 仅站内通知，优先覆盖“加入家庭申请/审批”链路。</div>
    </header>

    <AppCard title="站内通知" :subtitle="hasUnread ? `未读：${notifications.unreadCount}` : '暂无未读'">
      <EmptyState v-if="!session.initialized" title="加载中" description="初始化会话中…" />

      <div v-else-if="notifications.errorMessage" class="placeholder">{{ notifications.errorMessage }}</div>

      <EmptyState v-else-if="notifications.items.length === 0" title="暂无通知" description="v0.1 只覆盖加入家庭相关通知。" />

      <div v-else class="list">
        <button
          v-for="n in notifications.items"
          :key="n.id"
          class="item"
          type="button"
          :class="{ unread: !n.readAt }"
          @click="onOpen(n.id)"
        >
          <div class="row">
            <div class="itemTitle">{{ n.title }}</div>
            <div class="badge" v-if="!n.readAt">未读</div>
          </div>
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

.list {
  display: grid;
  gap: 10px;
}

.item {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.72);
  padding: 12px;
}

.item.unread {
  background: var(--brand-soft);
  border-color: rgba(255, 106, 61, 0.35);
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
}

.badge {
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
</style>
