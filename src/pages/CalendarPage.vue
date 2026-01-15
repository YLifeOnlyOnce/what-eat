<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { Dish, ID, ISODate } from '../domain/models'
import { dishRepo } from '../services/repositories/dishRepo'
import { useDaysStore } from '../stores/days'
import { useDishRatingsStore } from '../stores/dishRatings'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'
import { getMonthGrid, shiftYearMonth, toYearMonth, weekdayLabels, yearMonthToLabel } from '../utils/calendar'
import { toLocalISODate } from '../utils/date'

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const days = useDaysStore()
const dishRatings = useDishRatingsStore()

const month = ref(toYearMonth(new Date()))

const dishById = ref<Record<ID, Dish>>({})
const allDishes = ref<Dish[]>([])
const newDishDatesInMonth = ref<Set<string>>(new Set())

const canUse = computed(() => !!session.currentFamilyId)

const currentFamilyName = computed(() => {
  if (!session.currentFamilyId) return null
  const match = families.myFamilies.find((f) => f.id === session.currentFamilyId)
  return match?.name ?? session.currentFamilyId
})

const monthLabel = computed(() => yearMonthToLabel(month.value))
const grid = computed(() => getMonthGrid(month.value))
const weekdays = computed(() => weekdayLabels())

const recordByDate = computed(() => {
  const map: Record<
    string,
    {
      cookedCount: number
      plannedCount: number
      cookedDishIds: ID[]
      plannedDishIds: ID[]
      votePlanSourceVoteId?: ID
      votePlanAdjusted?: boolean
    }
  > = {}
  for (const record of days.records) {
    map[record.date] = {
      cookedCount: record.cooked.length,
      plannedCount: record.planned.length,
      cookedDishIds: record.cooked.map((d) => d.dishId),
      plannedDishIds: record.planned.map((d) => d.dishId),
      votePlanSourceVoteId: record.votePlanSourceVoteId,
      votePlanAdjusted: record.votePlanAdjusted,
    }
  }
  return map
})

function getDayNumber(date: ISODate): string {
  return date.slice(-2).replace(/^0/, '')
}

function dishImageUrl(dishId: ID): string | null {
  return dishById.value[dishId]?.imageUrl ?? null
}

function dishName(dishId: ID): string {
  return dishById.value[dishId]?.name ?? `\u83dc\u54c1(${dishId})`
}

function dishInitial(dishId: ID): string {
  const name = dishById.value[dishId]?.name?.trim()
  if (!name) return '?'
  return name.slice(0, 1)
}

function isWeekend(date: ISODate): boolean {
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return false
  const w = d.getDay()
  return w === 0 || w === 6
}

function previewDishIds(date: ISODate, limit = 2): { ids: ID[]; more: number } {
  const summary = recordByDate.value[date]
  if (!summary) return { ids: [], more: 0 }
  const all = [...summary.cookedDishIds, ...summary.plannedDishIds]
  const unique = [...new Set(all)].filter(Boolean)
  const ids = unique.slice(0, Math.max(0, limit))
  const more = Math.max(0, unique.length - ids.length)
  return { ids, more }
}

function ratingText(date: ISODate): string | null {
  const summary = recordByDate.value[date]
  if (!summary) return null
  const topDishId = summary.cookedDishIds[0] ?? summary.plannedDishIds[0]
  if (!topDishId) return null
  const r = dishRatings.getDishSummary(topDishId)
  if (!r || r.count <= 0 || r.avgStars === null) return null
  return `\u2605 ${r.avgStars.toFixed(1)} (${r.count})`
}

function cookedCount(date: ISODate): number {
  return recordByDate.value[date]?.cookedCount ?? 0
}

function plannedCount(date: ISODate): number {
  return recordByDate.value[date]?.plannedCount ?? 0
}

function hasVotePlan(date: ISODate): boolean {
  return !!recordByDate.value[date]?.votePlanSourceVoteId
}

function isVotePlanAdjusted(date: ISODate): boolean {
  return !!recordByDate.value[date]?.votePlanAdjusted
}

const monthStats = computed(() => {
  let cookedTotal = 0
  let plannedTotal = 0
  for (const record of days.records) {
    cookedTotal += record.cooked.length
    plannedTotal += record.planned.length
  }
  const newDishCount = allDishes.value.filter((d) => toLocalISODate(new Date(d.createdAt)).startsWith(month.value)).length
  return { cookedTotal, plannedTotal, newDishCount }
})

async function loadDishIndex(familyId: ID) {
  allDishes.value = await dishRepo.listAllDishes(familyId)
  dishById.value = Object.fromEntries(allDishes.value.map((d) => [d.id, d])) as Record<ID, Dish>
  recomputeNewDishDates()
}

function recomputeNewDishDates() {
  const set = new Set<string>()
  for (const dish of allDishes.value) {
    const day = toLocalISODate(new Date(dish.createdAt))
    if (day.startsWith(month.value)) set.add(day)
  }
  newDishDatesInMonth.value = set
}

async function refresh() {
  if (!session.currentFamilyId) return
  await families.loadMyFamilies()
  await days.loadMonth(month.value, session.currentFamilyId)
}

function prevMonth() {
  month.value = shiftYearMonth(month.value, -1)
}

function nextMonth() {
  month.value = shiftYearMonth(month.value, 1)
}

function goToday() {
  const today = toLocalISODate(new Date())
  router.push(`/calendar/${today}`)
}

function goFamily() {
  if (!session.currentFamilyId) return
  router.push(`/family/${session.currentFamilyId}`)
}

function goVotes() {
  router.push('/votes')
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    days.reset()
    dishRatings.reset()
    dishById.value = {}
    allDishes.value = []
    newDishDatesInMonth.value = new Set()
    if (!familyId) return
    await dishRatings.ensureLoaded(familyId)
    await refresh()
    await loadDishIndex(familyId)
  },
  { immediate: true }
)

watch(
  () => month.value,
  async () => {
    if (!session.currentFamilyId) return
    await days.loadMonth(month.value, session.currentFamilyId)
    recomputeNewDishDates()
  }
)

onMounted(async () => {
  if (!session.currentFamilyId) return
  await refresh()
  await loadDishIndex(session.currentFamilyId)
})
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="titleRow">
        <div class="title">日历</div>
        <div class="headerActions">
          <button class="ghost" type="button" :disabled="!canUse" @click="goVotes">投票</button>
          <button class="ghost" type="button" :disabled="!canUse" @click="goFamily">家庭</button>
          <button class="ghost" type="button" :disabled="!canUse" @click="goToday">今天</button>
        </div>
      </div>
      <div class="sub">
        <span v-if="canUse" class="chip">当前家庭：{{ currentFamilyName }}</span>
        <span v-else class="chip muted">未选择家庭</span>
      </div>
    </header>

    <AppCard title="月历" subtitle="点击某一天进入详情：计划菜 / 实际菜 / 上新。">
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="日历记录属于家庭域，选择家庭后才能查看/记录。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />

      <div v-else class="content">
        <div class="monthHeader">
          <button class="navBtn" type="button" @click="prevMonth">‹</button>
          <div class="monthLabel">{{ monthLabel }}</div>
          <button class="navBtn" type="button" @click="nextMonth">›</button>
        </div>

        <div class="weekRow">
          <div v-for="(w, idx) in weekdays" :key="w" class="weekCell" :class="{ weekend: idx >= 5 }">{{ w }}</div>
        </div>

        <div v-if="days.records.length > 0" class="statsRow">
          <span class="miniChip cooked">&#23454; {{ monthStats.cookedTotal }}</span>
          <span class="miniChip planned">&#35745; {{ monthStats.plannedTotal }}</span>
          <span v-if="monthStats.newDishCount > 0" class="miniChip new">&#19978;&#26032; {{ monthStats.newDishCount }}</span>
        </div>

        <div v-if="days.errorMessage" class="error">{{ days.errorMessage }}</div>
        <div v-if="days.loading" class="placeholder">加载中…</div>

        <div v-else class="grid">
          <button
            v-for="cell in grid"
            :key="cell.date"
            class="cell"
            type="button"
            :class="{
              dim: !cell.inMonth,
              today: cell.isToday,
              hasRecord: !!recordByDate[cell.date],
              weekend: isWeekend(cell.date),
            }"
            @click="router.push(`/calendar/${cell.date}`)"
          >
            <div class="cellTop">
              <div class="dayNum">{{ getDayNumber(cell.date) }}</div>
            </div>

            <div class="cellBody">
              <div v-if="previewDishIds(cell.date).ids.length > 0" class="thumbRow">
                <div v-for="dishId in previewDishIds(cell.date).ids" :key="dishId" class="thumb" :title="dishName(dishId)">
                  <img v-if="dishImageUrl(dishId)" class="thumbImg" :src="dishImageUrl(dishId) || ''" alt="" />
                  <div v-else class="thumbFallback">{{ dishInitial(dishId) }}</div>
                </div>
                <div v-if="previewDishIds(cell.date).more > 0" class="thumb more" aria-label="更多">
                  +{{ previewDishIds(cell.date).more }}
                </div>
              </div>

              <div class="chipRow">
                <span v-if="cookedCount(cell.date) > 0" class="miniChip cooked">实 {{ cookedCount(cell.date) }}</span>
                <span v-if="plannedCount(cell.date) > 0" class="miniChip planned">计 {{ plannedCount(cell.date) }}</span>
                <span v-if="hasVotePlan(cell.date)" class="miniChip vote">投票</span>
                <span v-if="isVotePlanAdjusted(cell.date)" class="miniChip adjusted">已调整</span>
                <span v-if="cookedCount(cell.date) + plannedCount(cell.date) <= 0" class="miniChip muted">未记录</span>
              </div>

              <div v-if="ratingText(cell.date)" class="metaRow">
                <span class="metaText">{{ ratingText(cell.date) }}</span>
              </div>

              <div v-if="newDishDatesInMonth.has(cell.date)" class="newRow">
                <span class="badge new" aria-label="上新">新</span>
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
  gap: 8px;
}

.titleRow {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.title {
  font-size: 22px;
  font-weight: 750;
  color: var(--text-1);
}

.headerActions {
  display: flex;
  gap: 8px;
}

.ghost {
  height: 34px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-weight: 650;
}

.ghost:disabled {
  opacity: 0.55;
}

.sub {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.chip {
  padding: 6px 10px;
  border-radius: 999px;
  background: var(--brand-soft);
  border: 1px solid var(--card-border);
  color: var(--text-1);
  font-size: 12px;
  font-weight: 650;
}

.chip.muted {
  background: rgba(0, 0, 0, 0.04);
  color: var(--text-2);
}

.content {
  display: grid;
  gap: 12px;
}

.monthHeader {
  display: grid;
  grid-template-columns: 40px 1fr 40px;
  align-items: center;
  gap: 10px;
}

.navBtn {
  height: 36px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  font-size: 18px;
}

.monthLabel {
  text-align: center;
  font-weight: 800;
}

.weekRow {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
}

.weekCell {
  text-align: center;
  font-size: 12px;
  color: var(--text-2);
  font-weight: 650;
}

.weekCell.weekend {
  color: var(--text-1);
}

.statsRow {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 8px;
}

.cell {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 10px 8px;
  min-height: 88px;
  min-width: 0;
  overflow: hidden;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 8px;
}

.cell:active {
  background: rgba(255, 106, 61, 0.06);
}

.cell.dim {
  opacity: 0.55;
}

.cell.today {
  border-color: rgba(255, 152, 102, 0.55);
  box-shadow: 0 0 0 3px rgba(255, 106, 61, 0.08);
}

.cell.hasRecord {
  background: rgba(255, 255, 255, 0.82);
}

.cell.weekend:not(.today) {
  border-color: rgba(255, 152, 102, 0.25);
}

.cell.weekend:not(.hasRecord):not(.today) {
  background: rgba(255, 152, 102, 0.05);
}

.cellTop {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.dayNum {
  font-weight: 800;
  font-size: 13px;
  color: var(--text-1);
}

.badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  font-size: 11px;
  font-weight: 750;
  color: var(--text-1);
  background: rgba(255, 255, 255, 0.7);
  white-space: nowrap;
}

.badge.new {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
  animation: pulse 1.6s ease-in-out infinite;
  padding: 1px 6px;
  font-size: 10px;
  transform-origin: center;
}

.newRow {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  margin-top: auto;
}

@keyframes pulse {
  0% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.04);
  }
  100% {
    transform: scale(1);
  }
}

.cellBody {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  min-height: 0;
}

.thumbRow {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  overflow: hidden;
}

.thumb {
  width: 26px;
  height: 26px;
  border-radius: 10px;
  border: 1px solid var(--card-border);
  overflow: hidden;
  background: rgba(0, 0, 0, 0.03);
  display: grid;
  place-items: center;
  color: var(--text-1);
  font-weight: 800;
  font-size: 12px;
}

.thumb.more {
  width: 30px;
  font-size: 11px;
  color: var(--text-2);
}

.thumbImg {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.thumbFallback {
  line-height: 1;
}

.chipRow {
  display: flex;
  flex-wrap: nowrap;
  gap: 6px;
  align-items: center;
  overflow: hidden;
}

.miniChip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  font-size: 11px;
  color: var(--text-1);
  font-weight: 750;
  background: rgba(255, 255, 255, 0.7);
  white-space: pre-wrap;
}

.miniChip.muted {
  color: var(--text-2);
  background: rgba(0, 0, 0, 0.04);
}

.miniChip.cooked {
  background: rgba(34, 197, 94, 0.12);
  border-color: rgba(34, 197, 94, 0.2);
}

.miniChip.planned {
  background: rgba(59, 130, 246, 0.12);
  border-color: rgba(59, 130, 246, 0.2);
}

.miniChip.vote {
  background: rgba(168, 85, 247, 0.12);
  border-color: rgba(168, 85, 247, 0.2);
}

.miniChip.adjusted {
  background: rgba(245, 158, 11, 0.12);
  border-color: rgba(245, 158, 11, 0.22);
}

.miniChip.new {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
}

.metaRow {
  display: flex;
  gap: 6px;
  align-items: center;
}

.metaText {
  font-size: 11px;
  color: var(--text-2);
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
}

.error {
  color: #b42318;
  font-size: 13px;
}
</style>
