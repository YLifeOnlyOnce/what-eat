<script setup lang="ts">
import { computed } from 'vue'

import { useUserProfileStore } from '../../stores/userProfiles'
import { resolveAvatarUrl } from '../../utils/avatarCatalog'

const props = withDefaults(
  defineProps<{
    userId: string
    size?: number
  }>(),
  {
    size: 24,
  }
)

const profiles = useUserProfileStore()

function hashToHue(input: string): number {
  let h = 0
  for (let i = 0; i < input.length; i++) {
    h = (h * 31 + input.charCodeAt(i)) >>> 0
  }
  return h % 360
}

const avatarStyle = computed(() => {
  const hue = hashToHue(props.userId ?? '')
  const size = Math.max(16, Math.min(64, Math.round(props.size)))
  const fontSize = Math.max(10, Math.round(size * 0.42))

  return {
    width: `${size}px`,
    height: `${size}px`,
    fontSize: `${fontSize}px`,
    background: `hsl(${hue} 70% 92%)`,
    borderColor: `hsl(${hue} 60% 78%)`,
    color: `hsl(${hue} 35% 28%)`,
  }
})

const avatarUrl = computed(() => {
  const avatarId = profiles.resolveAvatarId(props.userId)
  return resolveAvatarUrl(avatarId)
})

const text = computed(() => {
  const id = (props.userId ?? '').trim()
  if (!id) return '?'

  const normalized = id.replace(/[^a-zA-Z0-9]/g, '')
  if (normalized.length >= 2) return normalized.slice(0, 2).toUpperCase()
  if (normalized.length === 1) return normalized.toUpperCase()
  return id.slice(0, 1).toUpperCase()
})
</script>

<template>
  <div class="avatar" :style="avatarStyle" aria-hidden="true">
    <img v-if="avatarUrl" class="img" :src="avatarUrl" alt="" draggable="false" />
    <span v-else>{{ text }}</span>
  </div>
</template>

<style scoped>
.avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  font-weight: 850;
  line-height: 1;
  user-select: none;
  overflow: hidden;
}

.img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
