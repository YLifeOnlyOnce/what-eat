<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { ID } from '../domain/models'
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
const title = computed(() => (vote.value ? `投票：${isoDateToLabel(vote.value.targetDate)}` : '投票详情'))

function statusText(status: 'OPEN' | 'CLOSED') {
  return status === 'OPEN' ? '进行中' : '已结束'
}

function isMyOption(optionId: ID): boolean {
  return vote.value?.myBallot?.optionIds?.includes(optionId) ?? false
}

async function onToggle(optionId: ID) {
  if (!vote.value) return
  if (vote.value.status !== 'OPEN') return

  const current = vote.value.myBallot?.optionIds ?? []
  const set = new Set(current)
  if (set.has(optionId)) set.delete(optionId)
  else set.add(optionId)

  await votes.setBallotOptions(vote.value.id, [...set])
}

async function onCloseAndGenerate() {
  if (!vote.value) return
  const ok = window.confirm('结束投票并生成该日“计划菜（来源：投票）”吗？生成后仍允许在日详情里手动微调。')
  if (!ok) return
  await votes.closeAndGeneratePlan(vote.value.id, 3)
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
        @action="router.push('/')"
      />

      <div v-else class="content">
        <div v-if="votes.errorMessage" class="error">{{ votes.errorMessage }}</div>
        <div v-if="votes.loading" class="placeholder">加载中…</div>

        <EmptyState v-else-if="!vote" title="未找到投票" description="请返回列表重试。" action-text="返回" @action="router.push('/votes')" />

        <div v-else class="meta">
          <div class="row">
            <span class="chip">状态：{{ statusText(vote.status) }}</span>
            <span class="chip muted">截止：{{ vote.deadlineAt }}</span>
          </div>
          <div class="hint">
            投票结束后会生成该日的计划菜（source=vote）；生成后允许在日详情里手动增删改，但会保留来源标识。
          </div>
        </div>
      </div>
    </AppCard>

    <AppCard title="候选项" subtitle="卡片展示；点击即可投票（截止前可改票，以最后一次为准）。">
      <div v-if="vote" class="list">
        <button
          v-for="o in vote.options"
          :key="o.id"
          class="option"
          type="button"
          :disabled="vote.status !== 'OPEN' || votes.loading"
          :class="{ active: isMyOption(o.id) }"
          @click="onToggle(o.id)"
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
              <div v-if="isMyOption(o.id)" class="mini picked">已选择</div>
            </div>
          </div>
        </button>
      </div>
      <div v-else class="placeholder">加载中…</div>
    </AppCard>

    <AppCard title="操作" subtitle="投票/计划菜均无需审批。">
      <div class="actions">
        <button class="btn ghost" type="button" :disabled="!vote" @click="router.push('/votes')">返回列表</button>
        <button
          v-if="vote?.status === 'OPEN'"
          class="btn"
          type="button"
          :disabled="!vote || !canManage || votes.loading"
          @click="onCloseAndGenerate"
        >
          结束并生成计划
        </button>
        <button
          v-else
          class="btn"
          type="button"
          :disabled="!vote"
          @click="router.push(`/calendar/${vote?.targetDate}`)"
        >
          查看该日计划
        </button>
      </div>
      <div v-if="vote?.status === 'OPEN' && !canManage" class="hint">
        提示：仅 Owner/Admin 可手动结束投票；也会在截止时间后自动结束。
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

.btn:disabled {
  opacity: 0.55;
}
</style>
