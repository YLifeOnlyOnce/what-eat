<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import StarRating from '../components/ratings/StarRating.vue'
import { useUserLabel } from '../composables/useUserLabel'
import type { Dish, DishCategory, DishStatus, ID } from '../domain/models'
import { isCreatedToday } from '../utils/date'
import { useDishesStore } from '../stores/dishes'
import { useDishRatingsStore } from '../stores/dishRatings'
import { useSessionStore } from '../stores/session'

const props = defineProps<{ dishId: ID }>()

const router = useRouter()
const session = useSessionStore()
const dishes = useDishesStore()
const dishRatings = useDishRatingsStore()
const { label: userLabel, ensureLoaded: ensureUserLabelsLoaded } = useUserLabel()

const loading = ref(false)
const errorMessage = ref<string | null>(null)
const dish = ref<Dish | null>(null)

const canUse = computed(() => !!session.currentFamilyId)


function categoryLabel(category: DishCategory) {
  if (category === 'MEAT') return '荤菜'
  if (category === 'VEG') return '素菜'
  if (category === 'SOUP') return '汤'
  return '其他'
}

function statusLabel(status: DishStatus) {
  return status === 'ACTIVE' ? '启用中' : '已归档'
}

const isNew = computed(() => (dish.value ? isCreatedToday(dish.value.createdAt) : false))

const ratingSummary = computed(() => {
  if (!dish.value) return null
  return dishRatings.getDishSummary(dish.value.id)
})

const dishRatingItems = computed(() => {
  if (!dish.value) return []
  // 按最后一次更新时间倒序展示（越新的越靠前）。
  return [...dishRatings.getDishRatings(dish.value.id)].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
})

async function loadDish() {
  if (!session.currentFamilyId) return
  loading.value = true
  errorMessage.value = null
  try {
    dish.value = await dishes.getDish(props.dishId)
    if (!dish.value) errorMessage.value = '未找到该菜品（可能已被归档/删除）'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function onArchive() {
  if (!dish.value) return
  const ok = window.confirm('确认要归档该菜品吗？归档后仍可在“归档”筛选中查看并重新启用。')
  if (!ok) return
  await dishes.archiveDish(dish.value.id)
  await loadDish()
}

async function onActivate() {
  if (!dish.value) return
  const ok = window.confirm('确认要重新启用该菜品吗？启用后会回到“启用中”列表。')
  if (!ok) return
  await dishes.activateDish(dish.value.id)
  await loadDish()
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    if (!familyId) return
    await dishRatings.ensureLoaded(familyId)
    await ensureUserLabelsLoaded(dishRatings.getDishRatings(props.dishId).map((r) => r.userId), familyId)
    await loadDish()
  },
  { immediate: true }
)

onMounted(async () => {
  if (!session.currentFamilyId) return
  await dishRatings.ensureLoaded(session.currentFamilyId)
  await ensureUserLabelsLoaded(dishRatings.getDishRatings(props.dishId).map((r) => r.userId), session.currentFamilyId)
  await loadDish()
})
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">菜品详情</div>
      <button class="ghost" type="button" @click="router.push('/dishes')">返回列表</button>
    </header>

    <AppCard>
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="菜品库属于家庭域，选择家庭后才能查看菜品。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />

      <div v-else-if="loading" class="placeholder">加载中…</div>
      <EmptyState
        v-else-if="!dish"
        title="未找到菜品"
        :description="errorMessage ?? '请返回列表重试'"
        action-text="返回列表"
        @action="router.push('/dishes')"
      />

      <div v-else class="content">
        <div v-if="dish.imageUrl" class="coverWrap">
          <img class="cover" :src="dish.imageUrl" alt="" loading="lazy" />
        </div>
        <div class="nameRow">
          <div class="name">{{ dish.name }}</div>
          <span v-if="isNew" class="badge new">上新</span>
        </div>

        <div class="chips">
          <span class="chip">{{ categoryLabel(dish.category) }}</span>
          <span class="chip muted">{{ statusLabel(dish.status) }}</span>
          <span class="chip muted">ID: {{ dish.id }}</span>
        </div>

        <div class="meta">
          <div class="line">
            <span class="k">创建时间</span>
            <span class="v">{{ dish.createdAt }}</span>
          </div>
          <div v-if="dish.archivedAt" class="line">
            <span class="k">归档时间</span>
            <span class="v">{{ dish.archivedAt }}</span>
          </div>
          <div class="line">
            <span class="k">预估成本</span>
            <span class="v">{{ dish.estimatedCostYuan ?? '-' }}</span>
          </div>
          <div class="line">
            <span class="k">热量</span>
            <span class="v">{{ dish.caloriesKcal ?? '-' }}</span>
          </div>
        </div>

        <div v-if="dish.tags && dish.tags.length > 0" class="tags">
          <span v-for="t in dish.tags" :key="t" class="tag">#{{ t }}</span>
        </div>

        <div v-if="dishes.errorMessage" class="belowError">{{ dishes.errorMessage }}</div>
      </div>
    </AppCard>

    <AppCard title="评分" subtitle="按次评分：均分 + 次数 + 评分记录列表（只读展示）。">
      <div v-if="!dish" class="placeholder">请先选择菜品</div>

      <div v-else class="rating">
        <div class="line">
          <span class="k">均分</span>
          <span class="v">{{ ratingSummary?.avgStars ? ratingSummary.avgStars.toFixed(1) : '-' }}</span>
        </div>
        <div class="line">
          <span class="k">评分次数</span>
          <span class="v">{{ ratingSummary?.count ?? 0 }} 次</span>
        </div>

        <div class="ratingList">
          <div v-if="dishRatingItems.length === 0" class="comment muted">暂无评分记录</div>

          <div v-else class="list">
            <div v-for="r in dishRatingItems" :key="r.id" class="item">
              <div class="row">
                <StarRating :model-value="r.stars" readonly size="sm" />
                <span class="mini muted">{{ r.date }} · {{ userLabel(r.userId) }}</span>
              </div>
              <div v-if="r.comment" class="comment">“{{ r.comment }}”</div>
              <div v-else class="comment muted">（无评价）</div>
            </div>
          </div>
        </div>
      </div>
    </AppCard>

    <AppCard title="操作" subtitle="除加入家庭外，其他操作均无需审批。">
      <div class="actions">
        <button class="btn ghost" type="button" :disabled="!dish" @click="router.push(`/dishes/${props.dishId}/edit`)">
          编辑
        </button>
        <button
          v-if="dish?.status === 'ACTIVE'"
          class="btn danger"
          type="button"
          :disabled="!dish"
          @click="onArchive"
        >
          归档
        </button>
        <button v-else class="btn" type="button" :disabled="!dish" @click="onActivate">重新启用</button>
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
  grid-template-columns: 40px 1fr auto;
  align-items: center;
  gap: 10px;
}

.back {
  width: 40px;
  height: 36px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
}

.ghost {
  height: 36px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-weight: 650;
}

.title {
  font-size: 22px;
  font-weight: 750;
  color: var(--text-1);
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
}

.content {
  display: grid;
  gap: 10px;
}

.coverWrap {
  border-radius: 16px;
  overflow: hidden;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
}

.cover {
  display: block;
  width: 100%;
  height: 180px;
  object-fit: cover;
}

.nameRow {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.name {
  font-size: 18px;
  font-weight: 800;
  color: var(--text-1);
}

.badge {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  font-size: 12px;
  font-weight: 750;
}

.badge.new {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  padding: 6px 10px;
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.04);
  border: 1px solid var(--card-border);
  color: var(--text-1);
  font-size: 12px;
  font-weight: 650;
}

.chip.muted {
  color: var(--text-2);
  background: rgba(255, 255, 255, 0.6);
}

.meta {
  display: grid;
  gap: 6px;
  border-top: 1px solid var(--card-border);
  padding-top: 10px;
}

.line {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}

.k {
  color: var(--text-2);
}

.v {
  color: var(--text-1);
  text-align: right;
  word-break: break-all;
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tag {
  font-size: 12px;
  color: var(--text-2);
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
}

.belowError {
  color: #b42318;
  font-size: 13px;
}

.rating {
  display: grid;
  gap: 10px;
}

.ratingList {
  display: grid;
  gap: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--card-border);
}

.list {
  display: grid;
  gap: 10px;
}

.item {
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.65);
  padding: 10px 12px;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.mini {
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}

.mine {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 13px;
}

.comment {
  font-size: 13px;
  color: var(--text-1);
}

.comment.muted {
  color: var(--text-2);
}

.ratingActions {
  display: grid;
}

.actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.btn {
  padding: 12px 12px;
  border-radius: 12px;
  border: 1px solid var(--brand);
  background: var(--brand);
  color: #fff;
  font-weight: 750;
}

.btn.ghost {
  border-color: var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
}

.btn.danger {
  border-color: rgba(180, 35, 24, 0.35);
  background: rgba(180, 35, 24, 0.92);
}

.btn:disabled {
  opacity: 0.55;
}
</style>
