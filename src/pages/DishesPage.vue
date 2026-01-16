<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { DishCategory, DishStatus, ID } from '../domain/models'
import { useDishesStore } from '../stores/dishes'
import { useDishRatingsStore } from '../stores/dishRatings'
import { useSessionStore } from '../stores/session'
import { isCreatedToday } from '../utils/date'

const session = useSessionStore()
const dishes = useDishesStore()
const dishRatings = useDishRatingsStore()
const router = useRouter()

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

function openDish(dishId: ID) {
  router.push(`/dishes/${dishId}`)
}

function ratingText(dishId: ID): string {
  const summary = dishRatings.getDishSummary(dishId)
  if (summary.count <= 0 || summary.avgStars === null) return '★ -'
  return `★ ${summary.avgStars.toFixed(1)} (${summary.count}次)`
}

let keywordTimer: number | null = null
async function refresh() {
  await dishes.loadDishes(session.currentFamilyId ?? undefined)
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    if (!familyId) return
    await dishRatings.ensureLoaded(familyId)
    await refresh()
  },
  { immediate: true }
)

watch(
  () => [dishes.filters.status, dishes.filters.category],
  async () => {
    if (!session.currentFamilyId) return
    await refresh()
  }
)

watch(
  () => dishes.filters.keyword,
  () => {
    if (!session.currentFamilyId) return
    if (keywordTimer) window.clearTimeout(keywordTimer)
    keywordTimer = window.setTimeout(() => {
      refresh()
    }, 250)
  }
)

onMounted(async () => {
  if (session.currentFamilyId) await refresh()
})
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="titleRow">
        <div class="title">菜品</div>
        <button class="addBtn" type="button" :disabled="!canUse" @click="router.push('/dishes/new')">＋ 新增</button>
      </div>
      <div class="sub">以卡片方式维护家庭菜品库（上新/编辑/归档/启用）。</div>
    </header>

    <AppCard title="菜品库" subtitle="提示：只有加入家庭需要审批；菜品上新/编辑/归档均无需审批。">
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="菜品库属于家庭域，选择家庭后才能查看/新增菜品。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />

      <div v-else class="content">
        <div class="filters">
          <div class="filterRow">
            <div class="label">状态</div>
            <div class="seg">
              <button
                class="segBtn"
                type="button"
                :class="{ active: dishes.filters.status === 'ACTIVE' }"
                @click="dishes.setStatus('ACTIVE')"
              >
                启用中
              </button>
              <button
                class="segBtn"
                type="button"
                :class="{ active: dishes.filters.status === 'ARCHIVED' }"
                @click="dishes.setStatus('ARCHIVED')"
              >
                归档
              </button>
            </div>
          </div>

          <div class="filterRow">
            <div class="label">分类</div>
            <select v-model="dishes.filters.category" class="select">
              <option value="ALL">全部</option>
              <option value="MEAT">荤菜</option>
              <option value="VEG">素菜</option>
              <option value="SOUP">汤</option>
              <option value="OTHER">其他</option>
            </select>
          </div>

          <div class="filterRow">
            <div class="label">搜索</div>
            <input
              v-model="dishes.filters.keyword"
              class="input"
              placeholder="按菜品名称搜索（支持模糊匹配）"
              maxlength="30"
            />
          </div>
        </div>

        <div v-if="dishes.errorMessage" class="error">{{ dishes.errorMessage }}</div>

        <div v-if="dishes.loading" class="placeholder">加载中…</div>

        <EmptyState
          v-else-if="dishes.items.length === 0"
          title="还没有菜品"
          description="先新增几个常吃的菜品吧；后续日历/计划菜会复用这里的数据。"
          action-text="新增菜品"
          @action="router.push('/dishes/new')"
        />

        <div v-else class="list">
          <button
            v-for="dish in dishes.items"
            :key="dish.id"
            class="dishCard"
            type="button"
            @click="openDish(dish.id)"
          >
            <div class="dishCardInner">
              <div v-if="dish.imageUrl" class="coverThumb">
                <img class="coverThumbImg" :src="dish.imageUrl" alt="" loading="lazy" />
              </div>
              <div class="dishContent">
                <div class="row">
              <div class="name">{{ dish.name }}</div>
              <div class="badges">
                <span v-if="isCreatedToday(dish.createdAt)" class="badge new">上新</span>
                <span class="badge">{{ categoryLabel(dish.category) }}</span>
                <span class="badge muted">{{ statusLabel(dish.status) }}</span>
              </div>
            </div>

            <div class="metaRow">
              <span class="mini" v-if="dish.estimatedCostYuan !== undefined">成本：{{ dish.estimatedCostYuan }} 元</span>
              <span class="mini" v-if="dish.caloriesKcal !== undefined">热量：{{ dish.caloriesKcal }} kcal</span>
              <span class="mini muted">ID: {{ dish.id }}</span>
            </div>

            <div class="miniRow">
              <span class="mini muted">{{ ratingText(dish.id) }}</span>
            </div>

            <div v-if="dish.tags && dish.tags.length > 0" class="tags">
              <span v-for="t in dish.tags" :key="t" class="tag">#{{ t }}</span>
            </div>
              </div>
            </div>
          </button>
        </div>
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

.titleRow {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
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

.addBtn {
  height: 34px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid rgba(255, 152, 102, 0.35);
  background: var(--brand-soft);
  color: var(--text-1);
  font-weight: 750;
}

.addBtn:disabled {
  opacity: 0.55;
}

.content {
  display: grid;
  gap: 12px;
}

.filters {
  display: grid;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--card-border);
}

.filterRow {
  display: grid;
  grid-template-columns: 54px 1fr;
  align-items: center;
  gap: 10px;
}

.label {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 650;
}

.seg {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.segBtn {
  padding: 10px 10px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  color: var(--text-1);
  font-weight: 650;
}

.segBtn.active {
  border-color: rgba(255, 152, 102, 0.35);
  background: var(--brand-soft);
}

.input,
.select {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  padding: 10px 12px;
  outline: none;
  background: rgba(255, 255, 255, 0.8);
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.error {
  color: #b42318;
  font-size: 13px;
}

.list {
  display: grid;
  gap: 10px;
}

.dishCard {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.dishCard:active {
  background: rgba(255, 106, 61, 0.06);
}

.dishCardInner {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.coverThumb {
  width: 64px;
  height: 64px;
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

.badge.muted {
  color: var(--text-2);
}

.badge.new {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
}

.metaRow {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.miniRow {
  margin-top: 6px;
}

.mini {
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}

.tags {
  margin-top: 8px;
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
</style>
