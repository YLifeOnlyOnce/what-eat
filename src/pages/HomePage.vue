<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import UserAvatar from '../components/ui/UserAvatar.vue'
import { useUserLabel } from '../composables/useUserLabel'
import type { DayRecord, Dish, ID } from '../domain/models'
import { dayRepo } from '../services/repositories/dayRepo'
import { dishRepo } from '../services/repositories/dishRepo'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'
import { toLocalISODate } from '../utils/date'
import { familyRoleLabel } from '../utils/familyRole'

const route = useRoute()
const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const { label: userLabel, ensureLoaded: ensureUserLabelsLoaded } = useUserLabel()

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    await families.loadMyFamilies()
  },
  { immediate: true }
)

const currentFamily = computed(() => {
  if (!session.currentFamilyId) return null
  return families.myFamilies.find((f) => f.id === session.currentFamilyId) ?? null
})

const currentFamilyName = computed(() => {
  if (!session.currentFamilyId) return null
  return currentFamily.value?.name ?? session.currentFamilyId
})

const members = computed(() => {
  if (!session.currentFamilyId) return []
  return families.membersByFamily[session.currentFamilyId] ?? []
})

const today = computed(() => toLocalISODate(new Date()))
const todayRecord = ref<DayRecord | null>(null)
const todayDishById = ref<Record<ID, Dish | null>>({})
const todayLoading = ref(false)

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    todayRecord.value = null
    todayDishById.value = {}
    if (!session.initialized) return
    if (!familyId) return

    // Load member list for the current family menu page.
    await families.loadMembers(familyId)
    await ensureUserLabelsLoaded(
      (families.membersByFamily[familyId] ?? []).map((m) => m.userId),
      familyId
    )

    // Load today's planned dishes summary.
    todayLoading.value = true
    try {
      const record = await dayRepo.getDayRecord(familyId, today.value)
      todayRecord.value = record

      const dishIds = Array.from(new Set((record?.planned ?? []).map((d) => d.dishId)))
      const dishes = await Promise.all(dishIds.map((dishId) => dishRepo.getDish(familyId, dishId)))
      const map: Record<ID, Dish | null> = {}
      for (let i = 0; i < dishIds.length; i++) map[dishIds[i]!] = dishes[i] ?? null
      todayDishById.value = map
    } finally {
      todayLoading.value = false
    }
  },
  { immediate: true }
)

const todayPlanned = computed(() => todayRecord.value?.planned ?? [])
function dishName(dishId: ID): string {
  const match = todayDishById.value[dishId]
  return match?.name ?? `菜品(${dishId})`
}

function goSelectFamily() {
  router.push({ path: '/families', query: { redirect: route.fullPath } })
}

function goFamilyDetail() {
  if (!session.currentFamilyId) return
  router.push(`/family/${session.currentFamilyId}`)
}
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="titleRow">
        <div class="title">家庭</div>
        <div class="topActions">
          <button class="topBtn" type="button" @click="goSelectFamily">切换家庭</button>
          <!-- <button class="topBtn" type="button" @click="router.push('/notifications')">通知</button> -->
          <button class="topBtn" type="button" @click="router.push('/settings')">个人设置</button>
        </div>
      </div>
      <div class="meta">
        <span class="chip" v-if="session.currentFamilyId">当前家庭：{{ currentFamilyName }}</span>
        <span class="chip muted" v-else>未选择家庭</span>
      </div>
    </header>

    <div v-if="families.errorMessage" class="error">{{ families.errorMessage }}</div>

    <AppCard title="当前家庭" subtitle="仅展示当前选择的家庭；更多信息请在详情中查看。">
      <EmptyState
        v-if="!session.currentFamilyId"
        title="还没有选择家庭"
        description="先进入家庭选择页，创建或加入一个家庭，然后再进行菜品、日历、投票等操作。"
        action-text="去选择家庭"
        @action="goSelectFamily"
      />

      <div v-else class="familyInfo">
        <div class="familyName">{{ currentFamilyName }}</div>
        <div class="familyPrimaryAction">
          <button class="btn ghost small" type="button" @click="goFamilyDetail">查看家庭详情</button>
        </div>
      </div>
    </AppCard>

    <AppCard :title="`成员（${members.length}）`" subtitle="展示当前家庭成员（昵称体系：家庭昵称 > 全局名称 > userId）。">
      <div v-if="!session.currentFamilyId" class="placeholder">未选择家庭</div>
      <div v-else class="memberList">
        <div v-for="m in members" :key="m.userId" class="memberRow">
          <div class="memberLeft">
            <UserAvatar :user-id="m.userId" :size="22" />
            <div class="memberName">{{ userLabel(m.userId, { familyId: session.currentFamilyId }) }}</div>
          </div>
          <div class="memberRole">{{ familyRoleLabel(m.role) }}</div>
        </div>
        <div v-if="members.length === 0" class="placeholder">暂时没有成员信息</div>
      </div>
    </AppCard>

    <AppCard :title="`今日计划菜（${today}）`" subtitle="用于快速确认今天吃什么；详细编辑请进入日历。">
      <div v-if="!session.currentFamilyId" class="placeholder">未选择家庭</div>
      <div v-else>
        <div v-if="todayLoading" class="placeholder">加载中…</div>
        <div v-else-if="todayPlanned.length === 0" class="placeholder">
          今天还没有计划菜。
          <button class="linkBtn" type="button" @click="router.push(`/calendar/${today}`)">去安排</button>
        </div>
        <div v-else class="dishList">
          <div v-for="d in todayPlanned" :key="d.id" class="dishRow">
            <div class="dishName">{{ dishName(d.dishId) }}</div>
            <div class="dishMeta">{{ d.source === 'VOTE' ? '来源：投票' : '来源：手动' }}</div>
          </div>
          <div class="dishActions">
            <button class="btn ghost" type="button" @click="router.push('/calendar')">去日历</button>
            <button class="btn" type="button" @click="router.push(`/calendar/${today}`)">查看今日</button>
          </div>
        </div>
      </div>
    </AppCard>

    <AppCard title="快捷入口" subtitle="也可以直接使用底部 Tab 切换。">
      <div class="navGrid">
        <button class="navBtn" type="button" @click="router.push('/dishes')">菜品</button>
        <button class="navBtn" type="button" @click="router.push('/calendar')">日历</button>
        <button class="navBtn" type="button" @click="router.push('/votes')">投票</button>
        <button class="navBtn" type="button" @click="router.push('/notifications')">通知</button>
      </div>
      <div class="hint">
        提示：如果你在其他页面出现“请先选择家庭”的报错，先回到这里点击“切换”，再选择一个家庭。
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
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.topActions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.topBtn {
  padding: 8px 10px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  color: var(--text-1);
  font-weight: 750;
  font-size: 13px;
}

.title {
  font-size: 22px;
  font-weight: 750;
  color: var(--text-1);
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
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

.error {
  color: #b42318;
  background: rgba(180, 35, 24, 0.08);
  border: 1px solid rgba(180, 35, 24, 0.18);
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 13px;
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.familyInfo {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.familyName {
  font-size: 18px;
  font-weight: 800;
  color: var(--text-1);
}

.familyPrimaryAction {
  display: flex;
  justify-content: flex-end;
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

.btn.small {
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 13px;
}

.memberList {
  display: grid;
  gap: 10px;
}

.memberRow {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
}

.memberLeft {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.memberName {
  font-weight: 750;
  color: var(--text-1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.memberRole {
  flex: 0 0 auto;
  font-size: 12px;
  color: var(--text-2);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.5);
}

.dishList {
  display: grid;
  gap: 10px;
}

.dishRow {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
}

.dishName {
  font-weight: 750;
  color: var(--text-1);
}

.dishMeta {
  font-size: 12px;
  color: var(--text-2);
  white-space: nowrap;
}

.dishActions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.linkBtn {
  margin-left: 8px;
  padding: 6px 10px;
  border-radius: 10px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.8);
  color: var(--text-1);
  font-weight: 750;
  font-size: 12px;
}

.navGrid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.navBtn {
  padding: 12px 12px;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  color: var(--text-1);
  font-weight: 750;
  text-align: center;
}

.navBtn:active {
  background: var(--brand-soft);
}

.hint {
  margin-top: 10px;
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}
</style>
