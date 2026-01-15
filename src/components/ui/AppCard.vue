<script setup lang="ts">
defineProps<{
  title?: string
  subtitle?: string
}>()
</script>

<template>
  <section class="card">
    <header v-if="title || subtitle" class="header">
      <div class="titles">
        <h2 v-if="title" class="title">{{ title }}</h2>
        <p v-if="subtitle" class="subtitle">{{ subtitle }}</p>
      </div>
      <div class="right">
        <slot name="right" />
      </div>
    </header>
    <div class="body">
      <slot />
    </div>
  </section>
</template>

<style scoped>
.card {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 14px;
  box-shadow: var(--shadow-sm);
}

.header {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 14px 10px;
  border-bottom: 1px solid var(--card-border);
}

.titles {
  min-width: 0;
}

.title {
  margin: 0;
  font-size: 16px;
  line-height: 20px;
  font-weight: 650;
  color: var(--text-1);
}

.subtitle {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 16px;
  color: var(--text-2);
}

.right {
  flex: 0 0 auto;
  align-self: center;
}

.body {
  padding: 14px;
}
</style>

