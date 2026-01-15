<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import DishPickerModal from '../components/dishes/DishPickerModal.vue'
import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { Dish, ID, ISODate } from '../domain/models'
import { dishRepo } from '../services/repositories/dishRepo'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'
import { useVoteStore } from '../stores/votes'
import { toLocalISODate } from '../utils/date'

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const votes = useVoteStore()

const canUse = computed(() => !!session.currentFamilyId)
const currentFamily = computed(() => {
  if (!session.currentFamilyId) return null
  return families.myFamilies.find((f) => f.id === session.currentFamilyId) ?? null
})
const canCreate = computed(() => currentFamily.value?.myRole === 'OWNER' || currentFamily.value?.myRole === 'ADMIN')

const targetDate = ref<ISODate>(toLocalISODate(new Date()))
const deadlineLocal = ref('')
const selectedDishIds = ref<ID[]>([])
const selectedDishes = ref<Dish[]>([])

const pickerOpen = ref(false)

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultDeadline(): string {
  const d = new Date()
  d.setHours(d.getHours() + 12)
  return toDatetimeLocalValue(d)
}

function parseDatetimeLocalToISO(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) throw new Error('请填写截止时间')
  const parsed = new Date(trimmed)
  if (Number.isNaN(parsed.getTime())) throw new Error('截止时间格式不正确')
  return parsed.toISOString()
}

async function refreshSelectedDishes() {
  if (!session.currentFamilyId) return
  const next: Dish[] = []
  for (const id of selectedDishIds.value) {
    const dish = await dishRepo.getDish(session.currentFamilyId, id)
    if (dish && dish.status === 'ACTIVE') next.push(dish)
  }
  selectedDishes.value = next
}

function removeDish(dishId: ID) {
  selectedDishIds.value = selectedDishIds.value.filter((id) => id !== dishId)
}

async function onPickDish(dishId: ID) {
  if (selectedDishIds.value.includes(dishId)) return
  selectedDishIds.value = [...selectedDishIds.value, dishId]
  await refreshSelectedDishes()
}

async function onSubmit() {
  if (votes.loading) return
  if (!session.currentFamilyId) return
  if (!canCreate.value) return

  const deadlineAt = parseDatetimeLocalToISO(deadlineLocal.value)
  const voteId = await votes.createVote({
    targetDate: targetDate.value,
    deadlineAt,
    dishIds: selectedDishIds.value,
  })
  await router.replace(`/votes/${voteId}`)
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    selectedDishIds.value = []
    selectedDishes.value = []
    if (!familyId) return
    await families.loadMyFamilies()
  },
  { immediate: true }
)

watch(
  () => selectedDishIds.value,
  async () => {
    await refreshSelectedDishes()
  }
)

if (!deadlineLocal.value) deadlineLocal.value = defaultDeadline()
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">发起投票</div>
    </header>

    <AppCard title="配置" subtitle="投票结束后可一键生成某天的计划菜（source=vote）。">
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="投票属于家庭域，选择家庭后才能发起投票。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />

      <EmptyState
        v-else-if="!canCreate"
        title="暂无权限"
        :description="`仅 Owner/Admin 可发起投票（当前为 ${currentFamily?.myRole ?? '未知'}）。`"
        action-text="返回"
        @action="router.back()"
      />

      <div v-else class="form">
        <label class="field">
          <div class="label">目标日期</div>
          <input v-model="targetDate" class="input" type="date" />
        </label>

        <label class="field">
          <div class="label">截止时间</div>
          <input v-model="deadlineLocal" class="input" type="datetime-local" />
          <div class="hint">到点后投票会自动结束，也可以在详情页手动结束并生成计划菜。</div>
        </label>
      </div>
    </AppCard>

    <AppCard title="候选菜品" subtitle="至少选择 2 个；从菜品库选择（仅启用中的菜品可作为候选）。">
      <div v-if="canUse && canCreate" class="section">
        <button class="addBtn" type="button" @click="pickerOpen = true">＋ 添加候选菜品</button>

        <div v-if="selectedDishes.length === 0" class="placeholder">还没有候选菜品</div>

        <div v-else class="list">
          <div v-for="d in selectedDishes" :key="d.id" class="item">
            <div class="itemInner">
              <div v-if="d.imageUrl" class="coverThumb">
                <img class="coverThumbImg" :src="d.imageUrl" alt="" loading="lazy" />
              </div>
              <div class="itemContent">
                <div class="row">
                  <div class="name">{{ d.name }}</div>
                  <button class="remove" type="button" @click="removeDish(d.id)">移除</button>
                </div>
                <div class="mini muted">ID: {{ d.id }}</div>
              </div>
            </div>
          </div>
        </div>

        <div v-if="votes.errorMessage" class="error">{{ votes.errorMessage }}</div>
      </div>
    </AppCard>

    <AppCard title="提交" subtitle="提交后进入投票详情页；投票本身无需审批。">
      <div class="section">
        <button class="submit" type="button" :disabled="votes.loading || selectedDishIds.length < 2" @click="onSubmit">
          创建投票
        </button>
      </div>
    </AppCard>

    <DishPickerModal :open="pickerOpen" title="选择候选菜品" @close="pickerOpen = false" @select="onPickDish" />
  </div>
</template>

<style scoped>
.page {
  display: grid;
  gap: 12px;
}

.top {
  display: grid;
  grid-template-columns: 40px 1fr;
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

.title {
  font-size: 22px;
  font-weight: 750;
  color: var(--text-1);
}

.form {
  display: grid;
  gap: 12px;
}

.field {
  display: grid;
  gap: 8px;
}

.label {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 650;
}

.input {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  padding: 12px 12px;
  outline: none;
  background: rgba(255, 255, 255, 0.8);
}

.hint {
  font-size: 12px;
  color: var(--text-2);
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

.item {
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.itemInner {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.coverThumb {
  width: 56px;
  height: 56px;
  flex: 0 0 auto;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
}

.coverThumbImg {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: cover;
}

.itemContent {
  flex: 1 1 auto;
  min-width: 0;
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

.remove {
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-weight: 650;
  font-size: 12px;
}

.mini {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}

.error {
  color: #b42318;
  font-size: 13px;
}

.submit {
  padding: 12px 12px;
  border-radius: 12px;
  border: 1px solid var(--brand);
  background: var(--brand);
  color: #fff;
  font-weight: 750;
}

.submit:disabled {
  opacity: 0.55;
}
</style>
