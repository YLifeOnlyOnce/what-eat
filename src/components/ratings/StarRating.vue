<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    modelValue: number | null
    readonly?: boolean
    size?: 'sm' | 'md'
  }>(),
  {
    readonly: false,
    size: 'md',
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const max = 5

function setValue(v: number) {
  if (props.readonly) return
  emit('update:modelValue', v)
}

function isFilled(index: number) {
  const v = props.modelValue ?? 0
  return index <= v
}
</script>

<template>
  <div class="stars" :class="size">
    <button
      v-for="i in max"
      :key="i"
      class="star"
      type="button"
      :disabled="readonly"
      :class="{ filled: isFilled(i), readonly }"
      :aria-label="`评分 ${i} 星`"
      @click="setValue(i)"
    >
      {{ isFilled(i) ? '★' : '☆' }}
    </button>
  </div>
</template>

<style scoped>
.stars {
  display: inline-flex;
  gap: 6px;
  align-items: center;
}

.star {
  border: none;
  background: transparent;
  padding: 0;
  line-height: 1;
  color: rgba(0, 0, 0, 0.22);
  cursor: pointer;
}

.star.filled {
  color: #ff6a3d;
}

.star.readonly {
  cursor: default;
}

.stars.sm .star {
  font-size: 16px;
}

.stars.md .star {
  font-size: 20px;
}

.star:disabled {
  opacity: 1;
}
</style>

