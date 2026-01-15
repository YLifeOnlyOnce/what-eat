<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import DishPickerModal from '../components/dishes/DishPickerModal.vue'
import DishRatingSheet from '../components/ratings/DishRatingSheet.vue'
import StarRating from '../components/ratings/StarRating.vue'
import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import UserAvatar from '../components/ui/UserAvatar.vue'
import type { DayDish, DayRecord, Dish, ID, ISODate } from '../domain/models'
import { dishRepo } from '../services/repositories/dishRepo'
import { useDaysStore } from '../stores/days'
import { useDishRatingsStore } from '../stores/dishRatings'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'
import { isoDateToLabel, parseISODate } from '../utils/calendar'
import { toLocalISODate } from '../utils/date'

const props = defineProps<{ date: string }>()

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const days = useDaysStore()
const dishRatings = useDishRatingsStore()

const parsedDate = computed(() => {
  const match = /^\d{4}-\d{2}-\d{2}$/.test(props.date) ? (props.date as ISODate) : null
  if (!match) return null
  const parsed = parseISODate(match)
  if (!parsed) return null
  return match
})

const canUse = computed(() => !!session.currentFamilyId)
const dateLabel = computed(() => (parsedDate.value ? isoDateToLabel(parsedDate.value) : '日期无效'))

const dishById = ref<Record<ID, Dish>>({})
const newDishes = ref<Dish[]>([])

const pickerOpen = ref(false)
const pickerMode = ref<'PLANNED' | 'COOKED'>('PLANNED')

const ratingOpen = ref(false)
const ratingDishId = ref<ID | null>(null)
const ratingDayDishId = ref<ID | null>(null)
const ratingDishName = ref<string | undefined>(undefined)

const monthKey = computed(() => (parsedDate.value ? parsedDate.value.slice(0, 7) : null))

const record = computed<DayRecord | null>(() => {
  if (!parsedDate.value) return null
  return days.getRecord(parsedDate.value)
})

const planned = computed(() => record.value?.planned ?? [])
const cooked = computed(() => record.value?.cooked ?? [])
const hasVotePlan = computed(() => !!record.value?.votePlanSourceVoteId)
const votePlanVoteId = computed(() => record.value?.votePlanSourceVoteId ?? null)
const votePlanAdjusted = computed(() => !!record.value?.votePlanAdjusted)

const members = computed(() => {
  if (!session.currentFamilyId) return []
  return families.membersByFamily[session.currentFamilyId] ?? []
})

function dishImageUrl(dishId: ID): string | null {
  return dishById.value[dishId]?.imageUrl ?? null
}

function dishName(dishId: ID): string {
  return dishById.value[dishId]?.name ?? `菜品(${dishId})`
}

function plannedSourceLabel(d: DayDish): string {
  if (d.source === 'VOTE') return '来源：投票'
  return '来源：手动'
}

function cooksLabel(userIds?: ID[]): string {
  if (!userIds || userIds.length === 0) return '未标记'
  return userIds.map(userLabel).join('、')
}

function shortUserId(userId: ID): string {
  if (userId.length <= 8) return userId
  return `${userId.slice(0, 4)}…${userId.slice(-2)}`
}

const memberLabelById = computed<Record<ID, string>>(() => {
  const map: Record<ID, string> = {}
  for (const m of members.value) {
    map[m.userId] = m.userId === session.userId ? `${shortUserId(m.userId)}(我)` : shortUserId(m.userId)
  }
  return map
})

function userLabel(userId: ID): string {
  return memberLabelById.value[userId] ?? shortUserId(userId)
}

function myStars(dishId: ID): number | null {
  if (!session.userId) return null
  return dishRatings.getMyDishRating(dishId, session.userId)?.stars ?? null
}

function ratingSummaryLabel(dishId: ID): string {
  const summary = dishRatings.getDishSummary(dishId)
  if (!summary.avgStars) return '暂无评分'
  return `均分 ${summary.avgStars.toFixed(1)}（${summary.count}人）`
}

async function ensureMonthLoaded() {
  if (!session.currentFamilyId) return
  if (!monthKey.value) return
  if (days.activeMonth !== monthKey.value) {
    await days.loadMonth(monthKey.value, session.currentFamilyId)
  }
}

async function ensureDishLoaded(dishId: ID) {
  if (dishById.value[dishId]) return
  if (!session.currentFamilyId) return
  const dish = await dishRepo.getDish(session.currentFamilyId, dishId)
  if (!dish) return
  dishById.value = { ...dishById.value, [dishId]: dish }
}

async function refreshNewDishes() {
  if (!session.currentFamilyId) return
  if (!parsedDate.value) return

  const all = await dishRepo.listAllDishes(session.currentFamilyId)
  newDishes.value = all.filter((d) => toLocalISODate(new Date(d.createdAt)) === parsedDate.value)
}

function openPicker(mode: 'PLANNED' | 'COOKED') {
  pickerMode.value = mode
  pickerOpen.value = true
}

function openRating(d: DayDish) {
  ratingDishId.value = d.dishId
  ratingDayDishId.value = d.id
  ratingDishName.value = dishName(d.dishId)
  ratingOpen.value = true
}

async function onPickDish(dishId: ID) {
  if (!parsedDate.value) return
  if (!session.currentFamilyId) return

  await ensureMonthLoaded()
  if (pickerMode.value === 'PLANNED') {
    await days.addPlannedDish(parsedDate.value, dishId, { source: 'MANUAL' })
  } else {
    const cookedBy = session.userId ? [session.userId] : []
    await days.addCookedDish(parsedDate.value, dishId, cookedBy)
  }

  await ensureDishLoaded(dishId)
}

async function onRemovePlanned(dayDishId: ID) {
  if (!parsedDate.value) return
  const ok = window.confirm('确认删除这道计划菜吗？')
  if (!ok) return
  await days.removePlannedDish(parsedDate.value, dayDishId)
}

async function onMoveToCooked(dayDishId: ID) {
  if (!parsedDate.value) return
  const ok = window.confirm('将这道计划菜标记为“实际做过”吗？')
  if (!ok) return
  const cookedBy = session.userId ? [session.userId] : []
  await days.movePlannedToCooked(parsedDate.value, dayDishId, cookedBy)
}

async function onRemoveCooked(dayDishId: ID) {
  if (!parsedDate.value) return
  const ok = window.confirm('确认删除这道实际菜记录吗？')
  if (!ok) return
  await days.removeCookedDish(parsedDate.value, dayDishId)
}

async function toggleCooker(dayDishId: ID, userId: ID) {
  if (!parsedDate.value) return
  const current = cooked.value.find((d) => d.id === dayDishId)?.cookedByUserIds ?? []
  const set = new Set(current)
  if (set.has(userId)) set.delete(userId)
  else set.add(userId)
  await days.setCookedByUserIds(parsedDate.value, dayDishId, [...set])
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    dishById.value = {}
    newDishes.value = []
    if (!familyId) return
    await families.loadMyFamilies()
    await families.loadMembers(familyId)
    await ensureMonthLoaded()
    await dishRatings.ensureLoaded(familyId)
    await refreshNewDishes()
  },
  { immediate: true }
)

watch(
  () => props.date,
  async () => {
    await ensureMonthLoaded()
    await refreshNewDishes()
  }
)

watch(
  () => [planned.value, cooked.value],
  async () => {
    const ids = new Set<ID>()
    for (const d of planned.value) ids.add(d.dishId)
    for (const d of cooked.value) ids.add(d.dishId)
    for (const id of ids) {
      await ensureDishLoaded(id)
    }
  },
  { deep: true, immediate: true }
)

onMounted(async () => {
  if (!parsedDate.value) return
  if (!session.currentFamilyId) return
  await ensureMonthLoaded()
  await refreshNewDishes()
})
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">{{ dateLabel }}</div>
      <button class="ghost" type="button" @click="router.push('/calendar')">月历</button>
    </header>

    <AppCard>
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="日历记录属于家庭域，选择家庭后才能记录计划菜/实际菜。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />

      <EmptyState
        v-else-if="!parsedDate"
        title="日期无效"
        description="请从月历页面进入该页面。"
        action-text="返回月历"
        @action="router.push('/calendar')"
      />

      <div v-else class="summary">
        <div class="line">
          <span class="k">计划菜</span>
          <span class="v">{{ planned.length }} 道</span>
        </div>
        <div class="line">
          <span class="k">实际菜</span>
          <span class="v">{{ cooked.length }} 道</span>
        </div>
        <div v-if="hasVotePlan" class="line">
          <span class="k">投票计划</span>
          <span class="v">
            已生成
            <span v-if="votePlanAdjusted" class="tag">已微调</span>
            <button v-if="votePlanVoteId" class="link" type="button" @click="router.push(`/votes/${votePlanVoteId}`)">
              查看投票
            </button>
          </span>
        </div>
        <div class="hint">除加入家庭外，其他操作均无需审批；计划菜允许随时微调。</div>
        <div v-if="days.errorMessage" class="error">{{ days.errorMessage }}</div>
      </div>
    </AppCard>

    <AppCard title="计划菜（planned）" subtitle="从菜品库选择添加；支持删除或一键转为实际。">
      <div class="section">
        <button class="addBtn" type="button" :disabled="!parsedDate" @click="openPicker('PLANNED')">＋ 添加计划菜</button>

        <div v-if="planned.length === 0" class="placeholder">暂无计划菜</div>

        <div v-else class="list">
          <div v-for="d in planned" :key="d.id" class="item">
            <div class="itemInner">
              <div v-if="dishImageUrl(d.dishId)" class="coverThumb">
                <img class="coverThumbImg" :src="dishImageUrl(d.dishId) ?? ''" alt="" loading="lazy" />
              </div>
              <div class="itemContent">
                <div class="row">
                  <button class="nameBtn" type="button" @click="router.push(`/dishes/${d.dishId}`)">
                    {{ dishName(d.dishId) }}
                  </button>
                  <span class="tag muted">{{ plannedSourceLabel(d) }}</span>
                </div>
                <div class="mini muted">ID: {{ d.id }}</div>
              </div>
            </div>
            <div class="actions">
              <button class="btn ghost" type="button" @click="onMoveToCooked(d.id)">标记已做</button>
              <button class="btn danger" type="button" @click="onRemovePlanned(d.id)">删除</button>
            </div>
          </div>
        </div>
      </div>
    </AppCard>

    <AppCard title="实际菜（cooked）" subtitle="记录实际做过的菜，并标记“谁做的”（可多选）。">
      <div class="section">
        <button class="addBtn" type="button" :disabled="!parsedDate" @click="openPicker('COOKED')">＋ 添加实际菜</button>

        <div v-if="cooked.length === 0" class="placeholder">暂无实际菜记录</div>

        <div v-else class="list">
          <div v-for="d in cooked" :key="d.id" class="item">
            <div class="itemInner">
              <div v-if="dishImageUrl(d.dishId)" class="coverThumb">
                <img class="coverThumbImg" :src="dishImageUrl(d.dishId) ?? ''" alt="" loading="lazy" />
              </div>
              <div class="itemContent">
                <div class="row">
                  <button class="nameBtn" type="button" @click="router.push(`/dishes/${d.dishId}`)">
                    {{ dishName(d.dishId) }}
                  </button>
                  <span class="tag">{{ cooksLabel(d.cookedByUserIds) }}</span>
                </div>
                <div class="mini muted">ID: {{ d.id }}</div>
              </div>
            </div>

            <div class="ratingLine">
              <StarRating :model-value="myStars(d.dishId)" readonly size="sm" />
              <span class="mini muted">{{ ratingSummaryLabel(d.dishId) }}</span>
            </div>

            <div class="cooks">
              <div class="cookLabel">谁做的：</div>
              <div class="cookChips">
                <button
                  v-for="m in members"
                  :key="m.userId"
                  class="cookChip"
                  type="button"
                  :class="{ active: d.cookedByUserIds?.includes(m.userId) }"
                  @click="toggleCooker(d.id, m.userId)"
                  :title="m.userId"
                >
                  <UserAvatar :user-id="m.userId" :size="20" />
                  <span class="cookChipLabel">{{ userLabel(m.userId) }}</span>
                </button>
                <div v-if="members.length === 0" class="mini muted">暂无成员信息（可在家庭页加载）。</div>
              </div>
            </div>

            <div class="actions">
              <button class="btn ghost" type="button" @click="openRating(d)">
                {{ myStars(d.dishId) ? '修改评分' : '去评分' }}
              </button>
              <button class="btn danger" type="button" @click="onRemoveCooked(d.id)">删除</button>
            </div>
          </div>
        </div>
      </div>
    </AppCard>

    <AppCard title="上新" subtitle="当日创建的菜品会标记为上新。">
      <div class="section">
        <div v-if="newDishes.length === 0" class="placeholder">当天没有新增菜品</div>
        <div v-else class="list">
          <button v-for="d in newDishes" :key="d.id" class="itemBtn" type="button" @click="router.push(`/dishes/${d.id}`)">
            <div class="itemInner">
              <div v-if="d.imageUrl" class="coverThumb">
                <img class="coverThumbImg" :src="d.imageUrl" alt="" loading="lazy" />
              </div>
              <div class="itemContent">
                <div class="row">
              <div class="name">{{ d.name }}</div>
              <span class="tag new">上新</span>
            </div>
            <div class="mini muted">ID: {{ d.id }}</div>
              </div>
            </div>
          </button>
        </div>
      </div>
    </AppCard>

    <DishPickerModal
      :open="pickerOpen"
      :title="pickerMode === 'PLANNED' ? '添加计划菜' : '添加实际菜'"
      @close="pickerOpen = false"
      @select="onPickDish"
    />

    <DishRatingSheet
      :open="ratingOpen"
      :dish-id="ratingDishId"
      :dish-name="ratingDishName"
      :day-dish-id="ratingDayDishId"
      @close="ratingOpen = false"
      @saved="ratingOpen = false"
    />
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
  font-size: 18px;
  font-weight: 800;
  color: var(--text-1);
  min-width: 0;
}

.summary {
  display: grid;
  gap: 8px;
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
  font-weight: 650;
}

.tag {
  margin-left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: var(--brand-soft);
  font-weight: 750;
  font-size: 12px;
}

.link {
  margin-left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-weight: 650;
  font-size: 12px;
}

.hint {
  font-size: 12px;
  color: var(--text-2);
}

.error {
  color: #b42318;
  font-size: 13px;
}

.section {
  display: grid;
  gap: 10px;
}

.addBtn {
  height: 36px;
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

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
  padding: 6px 2px;
}

.list {
  display: grid;
  gap: 10px;
}

.itemInner {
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
  flex: 0 0 auto;
  background: rgba(0, 0, 0, 0.04);
}

.coverThumbImg {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.itemContent {
  flex: 1;
  min-width: 0;
}

.item,
.itemBtn {
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.itemBtn {
  text-align: left;
}

.itemBtn:active {
  background: rgba(255, 106, 61, 0.06);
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

.nameBtn {
  border: none;
  background: transparent;
  padding: 0;
  font: inherit;
  font-weight: 800;
  color: var(--text-1);
  text-align: left;
  cursor: pointer;
  min-width: 0;
}

.nameBtn:active {
  opacity: 0.8;
}

.mini {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}

.tag {
  font-size: 12px;
  color: var(--text-1);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.6);
}

.tag.muted {
  color: var(--text-2);
}

.tag.new {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
}

.actions {
  margin-top: 10px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.btn {
  padding: 10px 12px;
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

.cooks {
  margin-top: 10px;
  display: grid;
  grid-template-columns: 60px 1fr;
  gap: 10px;
  align-items: start;
}

.cookLabel {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 650;
  padding-top: 4px;
}

.cookChips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.cookChip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.75);
  color: var(--text-1);
  font-size: 12px;
  font-weight: 650;
}

.cookChipLabel {
  white-space: nowrap;
}

.cookChip.active {
  border-color: rgba(255, 152, 102, 0.35);
  background: var(--brand-soft);
}

.ratingLine {
  margin-top: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
</style>
