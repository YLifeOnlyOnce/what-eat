<script setup lang="ts">
defineProps<{
  title: string
  description?: string
  actionText?: string
}>()

defineEmits<{
  action: []
}>()
</script>

<template>
  <div class="wrap">
    <div class="icon" aria-hidden="true">🍲</div>
    <div class="title">{{ title }}</div>
    <div v-if="description" class="desc">{{ description }}</div>
    <button v-if="actionText" class="btn" type="button" @click="$emit('action')">
      {{ actionText }}
    </button>
  </div>
</template>

<style scoped>
.wrap {
  text-align: center;
  padding: 18px 14px;
}

.icon {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  display: grid;
  place-items: center;
  margin: 0 auto 12px;
  background: var(--brand-soft);
  border: 1px solid var(--card-border);
  font-size: 26px;
}

.title {
  font-size: 15px;
  font-weight: 650;
  color: var(--text-1);
}

.desc {
  margin-top: 6px;
  font-size: 13px;
  line-height: 18px;
  color: var(--text-2);
}

.btn {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: 12px;
  border: 1px solid var(--brand);
  background: var(--brand);
  color: #fff;
  font-weight: 650;
}

.btn:active {
  transform: translateY(1px);
}
</style>

