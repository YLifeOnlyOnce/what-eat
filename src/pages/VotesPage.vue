<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'
import { useVoteStore } from '../stores/votes'
import { isoDateToLabel } from '../utils/calendar'

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const votes = useVoteStore()

const canUse = computed(() => !!session.currentFamilyId)
const currentFamily = computed(() => {
  if (!session.currentFamilyId) return null
  return families.myFamilies.find((f) => f.id === session.currentFamilyId) ?? null
})

// 家庭成员均可发起投票；如果用户被移出家庭，currentFamily 会为空（但 session.currentFamilyId 可能仍有值）。
const canCreate = computed(() => !!currentFamily.value)

function statusText(status: 'OPEN' | 'CLOSED') {
  return status === 'OPEN' ? '进行中' : '已结束'
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    votes.reset()
    if (!familyId) return
    await families.loadMyFamilies()
    await votes.loadVotes()
  },
  { immediate: true }
)

onMounted(async () => {
  if (!session.currentFamilyId) return
  await families.loadMyFamilies()
  await votes.loadVotes()
})
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="titleRow">
        <div class="title">投票</div>
        <button class="addBtn" type="button" :disabled="!canUse || !canCreate" @click="router.push('/votes/new')">
          + 发起
        </button>
      </div>
      <div class="sub">用于生成“计划菜（source=vote）”，生成后仍允许在日详情里手动微调并保留来源。</div>
    </header>

    <AppCard title="投票列表" subtitle="卡片展示；只有加入家庭需要审批，投票/计划菜无需审批。">
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="投票属于家庭域，选择家庭后才能查看/发起投票。"
        action-text="去选择家庭"
        @action="router.push('/families')"
      />

      <EmptyState
        v-else-if="!canCreate"
        title="当前家庭不可用"
        description="你可能已被移出该家庭，请重新选择家庭后再查看/发起投票。"
        action-text="去选择家庭"
        @action="router.push('/families')"
      />

      <div v-else class="content">
        <div v-if="votes.errorMessage" class="error">{{ votes.errorMessage }}</div>
        <div class="hint">提示：家庭成员均可发起投票；结束投票/发布结果仍由 Owner/Admin 操作。</div>
        <div v-if="votes.loading" class="placeholder">加载中...</div>

        <EmptyState
          v-else-if="votes.items.length === 0"
          title="还没有投票"
          description="可以先发起一个投票来决定某天吃什么。"
          action-text="发起投票"
          @action="router.push('/votes/new')"
        />

        <div v-else class="list">
          <button
            v-for="v in votes.items"
            :key="v.id"
            class="voteCard"
            type="button"
            @click="router.push(`/votes/${v.id}`)"
          >
            <div class="row">
              <div class="name">{{ isoDateToLabel(v.targetDate) }}</div>
              <span class="tag" :class="{ open: v.status === 'OPEN' }">{{ statusText(v.status) }}</span>
            </div>
            <div class="mini muted">截止：{{ v.deadlineAt }}</div>
            <div class="mini">候选：{{ v.options.length }} · 已投：{{ v.myBallot ? '是' : '否' }}</div>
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
  gap: 10px;
}

.hint {
  color: var(--text-2);
  font-size: 12px;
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

.voteCard {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.voteCard:active {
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

.tag {
  font-size: 12px;
  color: var(--text-2);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.6);
}

.tag.open {
  background: var(--brand-soft);
  border-color: rgba(255, 152, 102, 0.35);
  color: var(--text-1);
}

.mini {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}
</style>

