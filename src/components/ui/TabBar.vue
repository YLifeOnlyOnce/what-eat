<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'

import { useNotificationStore } from '../../stores/notifications'

type Tab = {
  to: string
  label: string
  icon: string
  showDot?: boolean
}

// Keep tab icons ASCII-only to avoid emoji encoding issues on Windows terminals/editors.
const tabs: Tab[] = [
  { to: '/', label: '家庭', icon: '🏠' },
  { to: '/dishes', label: '菜品', icon: '🍜' },
  { to: '/calendar', label: '日历', icon: '🗓️' },
  { to: '/votes', label: '投票', icon: '🗳️' },
  { to: '/notifications', label: '通知', icon: '🔔', showDot: true },
]

const route = useRoute()
const currentPath = computed(() => route.path)
const notifications = useNotificationStore()

function isActive(tabTo: string) {
  if (tabTo === '/') {
    // Treat family-related routes as "Home/Family" tab active.
    return (
      currentPath.value === '/' ||
      currentPath.value.startsWith('/families') ||
      currentPath.value.startsWith('/family/') ||
      currentPath.value.startsWith('/join')
    )
  }
  return currentPath.value === tabTo || currentPath.value.startsWith(`${tabTo}/`)
}
</script>

<template>
  <nav
    class="tabbar"
    aria-label="主导航"
    :style="{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }"
  >
    <RouterLink
      v-for="tab in tabs"
      :key="tab.to"
      class="tab"
      :class="{ active: isActive(tab.to) }"
      :to="tab.to"
    >
      <span class="icon" aria-hidden="true">
        {{ tab.icon }}
        <span v-if="tab.showDot && notifications.unreadCount > 0" class="dot" aria-hidden="true" />
      </span>
      <span class="label">{{ tab.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 10px 10px calc(10px + env(safe-area-inset-bottom, 0px));
  background: rgba(255, 255, 255, 0.86);
  backdrop-filter: blur(16px);
  border-top: 1px solid var(--card-border);
  display: grid;
  gap: 8px;
  z-index: 50;
}

.tab {
  text-decoration: none;
  color: var(--text-2);
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 8px 6px;
  border-radius: 14px;
}

.tab:active {
  background: var(--brand-soft);
}

.tab.active {
  color: var(--text-1);
  background: var(--brand-soft);
  border: 1px solid rgba(255, 152, 102, 0.35);
}

.icon {
  position: relative;
  font-size: 18px;
  line-height: 18px;
}

.dot {
  position: absolute;
  right: -2px;
  top: -2px;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #ff3b30;
  border: 2px solid rgba(255, 255, 255, 0.95);
}

.label {
  font-size: 12px;
  line-height: 12px;
  font-weight: 650;
}
</style>
