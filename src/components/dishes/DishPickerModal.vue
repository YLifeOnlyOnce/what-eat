<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { Dish, ID } from '../../domain/models'
import { dishRepo } from '../../services/repositories/dishRepo'
import { useDishRatingsStore } from '../../stores/dishRatings'
import { useSessionStore } from '../../stores/session'
import { isCreatedToday } from '../../utils/date'

const props = defineProps<{
  open: boolean
  title?: string
}>()

const emit = defineEmits<{
  close: []
  select: [dishId: ID]
}>()

const session = useSessionStore()
const dishRatings = useDishRatingsStore()

const loading = ref(false)
const errorMessage = ref<string | null>(null)
const keyword = ref('')
const items = ref<Dish[]>([])

const resolvedTitle = computed(() => props.title ?? '选择菜品')

function categoryLabel(category: Dish['category']) {
  if (category === 'MEAT') return '荤菜'
  if (category === 'VEG') return '素菜'
  if (category === 'SOUP') return '汤'
  return '其他'
}

function ratingText(dishId: ID): string {
  const summary = dishRatings.getDishSummary(dishId)
  if (summary.count <= 0 || summary.avgStars === null) return '★ -'
  return `★ ${summary.avgStars.toFixed(1)} (${summary.count})`
}

async function refresh() {
  if (!props.open) return
  if (!session.currentFamilyId) return

  loading.value = true
  errorMessage.value = null
  try {
    await dishRatings.ensureLoaded(session.currentFamilyId)
    items.value = await dishRepo.listDishes(session.currentFamilyId, {
      status: 'ACTIVE',
      keyword: keyword.value,
    })
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载失败'
  } finally {
    loading.value = false
  }
}

let keywordTimer: number | null = null
watch(
  () => keyword.value,
  () => {
    if (!props.open) return
    if (keywordTimer) window.clearTimeout(keywordTimer)
    keywordTimer = window.setTimeout(() => {
      refresh()
    }, 250)
  }
)

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    await refresh()
  },
  { immediate: true }
)

watch(
  () => session.currentFamilyId,
  async () => {
    if (!props.open) return
    await refresh()
  }
)

function onPick(dishId: ID) {
  emit('select', dishId)
  emit('close')
}
</script>

<template>
  <div v-if="open" class="mask" role="dialog" aria-modal="true">
    <div class="sheet">
      <header class="header">
        <div class="title">{{ resolvedTitle }}</div>
        <button class="close" type="button" @click="$emit('close')">关闭</button>
      </header>

      <div v-if="!session.currentFamilyId" class="placeholder">请先选择家庭</div>

      <div v-else class="content">
        <input v-model="keyword" class="input" placeholder="搜索菜品名称" maxlength="30" />

        <div v-if="errorMessage" class="error">{{ errorMessage }}</div>
        <div v-if="loading" class="placeholder">加载中…</div>

        <div v-else class="list">
          <button v-for="dish in items" :key="dish.id" class="dish" type="button" @click="onPick(dish.id)">
            <div class="dishInner">
              <div v-if="dish.imageUrl" class="coverThumb">
                <img class="coverThumbImg" :src="dish.imageUrl" alt="" loading="lazy" />
              </div>
              <div class="dishContent">
                <div class="row">
              <div class="name">{{ dish.name }}</div>
              <div class="badges">
                <span v-if="isCreatedToday(dish.createdAt)" class="badge new">上新</span>
                <span class="badge">{{ categoryLabel(dish.category) }}</span>
              </div>
            </div>
            <div class="miniRow">
              <span class="mini muted">ID: {{ dish.id }}</span>
              <span class="mini muted">{{ ratingText(dish.id) }}</span>
            </div>
              </div>
            </div>
          </button>

          <div v-if="items.length === 0" class="placeholder">暂无可选菜品（请先在菜品库新增）。</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: grid;
  align-items: end;
  z-index: 80;
}

.sheet {
  background: rgba(255, 255, 255, 0.96);
  border-top-left-radius: 18px;
  border-top-right-radius: 18px;
  padding: 16px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  max-height: min(75vh, 640px);
  overflow: auto;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.title {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-1);
}

.close {
  height: 34px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-weight: 650;
}

.content {
  margin-top: 12px;
  display: grid;
  gap: 10px;
}

.input {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  padding: 10px 12px;
  outline: none;
  background: rgba(255, 255, 255, 0.8);
}

.error {
  color: #b42318;
  font-size: 13px;
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
  padding: 8px 2px;
}

.list {
  display: grid;
  gap: 10px;
}

.dish {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.dish:active {
  background: rgba(255, 106, 61, 0.06);
}

.dishInner {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.coverThumb {
  width: 54px;
  height: 54px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  flex: 0 0 auto;
}

.coverThumbImg {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.dishContent {
  min-width: 0;
  flex: 1;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.name {
  font-weight: 800;
  color: var(--text-1);
}

.badges {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}

.badge {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.6);
  font-size: 12px;
  color: var(--text-1);
  font-weight: 650;
}

.badge.new {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
}

.miniRow {
  margin-top: 6px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.mini {
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}
</style>
