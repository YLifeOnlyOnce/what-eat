<script setup lang="ts">
import { onMounted } from 'vue'
import TabBar from './components/ui/TabBar.vue'
import { initStorage } from './services/storage/storage'
import { useSessionStore } from './stores/session'
import { useNotificationStore } from './stores/notifications'

const session = useSessionStore()
const notifications = useNotificationStore()

onMounted(async () => {
  initStorage()
  await session.initSession()
  await notifications.refreshUnreadCount()
})
</script>

<template>
  <div class="app">
    <main class="content">
      <RouterView />
    </main>
    <TabBar />
  </div>
</template>

<style scoped>
.app {
  min-height: 100vh;
  background: var(--bg);
}

.content {
  max-width: 640px;
  margin: 0 auto;
  padding: 16px 14px calc(90px + env(safe-area-inset-bottom, 0px));
}
</style>
