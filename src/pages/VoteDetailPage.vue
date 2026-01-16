<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { ID } from '../domain/models'
import { dayRepo } from '../services/repositories/dayRepo'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'
import { useVoteStore } from '../stores/votes'
import { isoDateToLabel } from '../utils/calendar'

const props = defineProps<{ voteId: ID }>()

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const votes = useVoteStore()

const canUse = computed(() => !!session.currentFamilyId)
const currentFamily = computed(() => {
  if (!session.currentFamilyId) return null
  return families.myFamilies.find((f) => f.id === session.currentFamilyId) ?? null
})
const canManage = computed(() => currentFamily.value?.myRole === 'OWNER' || currentFamily.value?.myRole === 'ADMIN')

const vote = computed(() => votes.active)

// Vote candidates are shown in creation order (no sorting).
const options = computed(() => vote.value?.options ?? [])

// 投票结束后不自动生成计划菜；Owner/Admin 会在结束后选择候选并发布结果生成计划菜。
const selectedDishIds = ref<ID[]>([])

const title = computed(() => (vote.value ? `投票：${isoDateToLabel(vote.value.targetDate)}` : '投票详情'))
const optionsSubtitle = computed(() =>
  vote.value?.status === 'OPEN'
    ? '卡片展示；点击即可投票（支持多选，截止前可改票，以最后一次为准）'
    : '候选列表展示；投票已结束（Owner/Admin 可选择候选并发布结果生成计划）'
)
const metaHint = computed(() => {
  if (!vote.value) return ''
  if (vote.value.status === 'OPEN') return '支持多选；截止前可随时改票，以最后一次提交为准。'
  return '投票结束后不会自动生成计划菜；Owner/Admin 需要选择要生成的候选并发布结果。'
})

function statusText(status: 'OPEN' | 'CLOSED') {
  return status === 'OPEN' ? '进行中' : '已结束'
}

function isMyOption(optionId: ID): boolean {
  return vote.value?.myBallot?.optionIds?.includes(optionId) ?? false
}

function isSelectedDish(dishId: ID): boolean {
  return selectedDishIds.value.includes(dishId)
}

function toggleSelectedDish(dishId: ID) {
  const set = new Set(selectedDishIds.value)
  if (set.has(dishId)) set.delete(dishId)
  else set.add(dishId)
  selectedDishIds.value = [...set]
}

function isOptionActive(optionId: ID, dishId: ID): boolean {
  if (!vote.value) return false
  if (vote.value.status === 'OPEN') return isMyOption(optionId)
  if (vote.value.status === 'CLOSED' && canManage.value) return isSelectedDish(dishId)
  return false
}

async function onToggleBallot(optionId: ID) {
  if (!vote.value) return
  if (vote.value.status !== 'OPEN') return

  const current = vote.value.myBallot?.optionIds ?? []
  const set = new Set(current)
  if (set.has(optionId)) set.delete(optionId)
  else set.add(optionId)

  await votes.setBallotOptions(vote.value.id, [...set])
}

async function onOptionClick(optionId: ID, dishId: ID) {
  if (!vote.value) return
  if (vote.value.status === 'OPEN') {
    await onToggleBallot(optionId)
    return
  }
  if (vote.value.status === 'CLOSED' && canManage.value) {
    toggleSelectedDish(dishId)
  }
}

async function onCloseVote() {
  if (!vote.value) return
  if (vote.value.status !== 'OPEN') return
  if (!canManage.value) return

  const ok = window.confirm('确认结束投票吗？结束后将无法继续投票。你可以在结束后选择候选并发布结果生成计划菜。')
  if (!ok) return

  await votes.closeVote(vote.value.id)
}

async function onDeleteVote() {
  if (!vote.value) return
  if (!canManage.value) return

  const ok = window.confirm('确认删除该投票吗？删除后将无法恢复，但不会影响已生成的计划菜。')
  if (!ok) return

  await votes.deleteVote(vote.value.id)
  await router.push('/votes')
}

async function onPublishResultAndGenerate() {
  if (!vote.value) return
  if (vote.value.status !== 'CLOSED') return
  if (!canManage.value) return
  if (!session.currentFamilyId) return

  const picked = [...new Set(selectedDishIds.value)]
  if (picked.length <= 0) {
    window.alert('请至少选择 1 个候选菜品，再发布结果。')
    return
  }

  // 当前实现会直接覆盖 planned：在 UI 上提前做一次确认，避免误操作。
  const record = await dayRepo.getDayRecord(session.currentFamilyId, vote.value.targetDate)
  if ((record?.planned?.length ?? 0) > 0) {
    const ok = window.confirm(
      `该日期已存在 ${record?.planned?.length ?? 0} 道“计划菜”。发布结果会覆盖为本次投票生成的计划菜，是否继续？`
    )
    if (!ok) return
  }

  await votes.publishResultAndGeneratePlan(vote.value.id, picked)
  await router.push(`/calendar/${vote.value.targetDate}`)
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    votes.active = null
    if (!familyId) return
    await families.loadMyFamilies()
    await votes.loadVote(props.voteId)
  },
  { immediate: true }
)

// 如果候选发生变化（例如数据刷新），清理掉不在候选中的 dishId。
watch(
  () => vote.value?.options,
  () => {
    const allowed = new Set((vote.value?.options ?? []).map((o) => o.dishId))
    selectedDishIds.value = selectedDishIds.value.filter((id) => allowed.has(id))
  }
)

onMounted(async () => {
  if (!session.currentFamilyId) return
  await families.loadMyFamilies()
  await votes.loadVote(props.voteId)
})
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">{{ title }}</div>
    </header>

    <AppCard>
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="投票属于家庭域，选择家庭后才能查看/投票。"
        action-text="去选择家庭"
        @action="router.push('/families')"
      />

      <div v-else class="content">
        <div v-if="votes.errorMessage" class="error">{{ votes.errorMessage }}</div>
        <div v-if="votes.loading" class="placeholder">加载中...</div>

        <EmptyState v-else-if="!vote" title="未找到投票" description="请返回列表重试。" action-text="返回" @action="router.push('/votes')" />

        <div v-else class="meta">
          <div class="row">
            <span class="chip">状态：{{ statusText(vote.status) }}</span>
            <span class="chip muted">截止：{{ vote.deadlineAt }}</span>
          </div>
          <div class="hint">{{ metaHint }}</div>
          <div v-if="vote.status === 'CLOSED' && canManage" class="hint">
            已选择：{{ selectedDishIds.length }} 道（点击候选卡片可勾选/取消）。
          </div>
        </div>
      </div>
    </AppCard>

    <AppCard title="候选项" :subtitle="optionsSubtitle">
      <div v-if="vote" class="list">
        <button
          v-for="o in options"
          :key="o.id"
          class="option"
          type="button"
          :disabled="votes.loading || (vote.status === 'CLOSED' && !canManage)"
          :class="{ active: isOptionActive(o.id, o.dishId) }"
          @click="onOptionClick(o.id, o.dishId)"
        >
          <div class="optionInner">
            <div v-if="o.dish?.imageUrl" class="coverThumb">
              <img class="coverThumbImg" :src="o.dish.imageUrl" alt="" loading="lazy" />
            </div>
            <div class="optionContent">
              <div class="row">
                <div class="name">{{ o.dish?.name ?? `菜品(${o.dishId})` }}</div>
                <span class="count">{{ o.count }} 票</span>
              </div>
              <div class="mini muted">ID: {{ o.dishId }}</div>
              <div v-if="vote.status === 'OPEN' && isMyOption(o.id)" class="mini picked">已投</div>
              <div v-else-if="vote.status === 'CLOSED' && canManage && isSelectedDish(o.dishId)" class="mini picked">已勾选生成计划</div>
            </div>
          </div>
        </button>
      </div>
      <div v-else class="placeholder">加载中...</div>
    </AppCard>

    <AppCard title="操作" subtitle="投票/计划菜均无需审批">
      <div class="actions">
        <button v-if="vote && canManage" class="btn danger" type="button" :disabled="votes.loading" @click="onDeleteVote">
          删除投票
        </button>
        <button class="btn ghost" type="button" :disabled="!vote" @click="router.push('/votes')">返回列表</button>

        <button v-if="vote?.status === 'OPEN'" class="btn" type="button" :disabled="!canManage || votes.loading" @click="onCloseVote">
          结束投票
        </button>

        <button
          v-if="vote?.status === 'CLOSED' && canManage"
          class="btn"
          type="button"
          :disabled="votes.loading || selectedDishIds.length <= 0"
          @click="onPublishResultAndGenerate"
        >
          发布结果并生成计划
        </button>

        <button
          v-if="vote?.status === 'CLOSED'"
          class="btn ghost"
          type="button"
          :disabled="!vote"
          @click="router.push(`/calendar/${vote?.targetDate}`)"
        >
          查看该日计划
        </button>
      </div>

      <div v-if="vote?.status === 'OPEN' && !canManage" class="hint">提示：仅 Owner/Admin 可手动结束投票；到截止时间后会在刷新时自动截止。</div>
      <div v-else-if="vote?.status === 'CLOSED' && !canManage" class="hint">提示：投票已结束，等待 Owner/Admin 选择候选并发布结果。</div>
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
  font-size: 18px;
  font-weight: 800;
  color: var(--text-1);
  min-width: 0;
}

.content {
  display: grid;
  gap: 10px;
}

.meta {
  display: grid;
  gap: 8px;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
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

.hint {
  font-size: 12px;
  color: var(--text-2);
}

.error {
  color: #b42318;
  font-size: 13px;
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
}

.list {
  display: grid;
  gap: 10px;
}

.option {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.option:active {
  background: rgba(255, 106, 61, 0.06);
}

.option.active {
  border-color: rgba(255, 152, 102, 0.55);
  background: var(--brand-soft);
}

.optionInner {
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

.optionContent {
  flex: 1 1 auto;
  min-width: 0;
}

.name {
  font-weight: 800;
  color: var(--text-1);
}

.count {
  font-size: 12px;
  color: var(--text-2);
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.6);
  padding: 2px 8px;
  border-radius: 999px;
}

.mini {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}

.picked {
  color: var(--brand);
  font-weight: 750;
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
  border-color: rgba(180, 35, 24, 0.45);
  background: rgba(180, 35, 24, 0.92);
}

.btn:disabled {
  opacity: 0.55;
}
</style>

