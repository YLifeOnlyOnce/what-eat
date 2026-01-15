<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import UserAvatar from '../components/ui/UserAvatar.vue'
import type { ID } from '../domain/models'
import { useFamilyStore } from '../stores/family'
import { useSessionStore } from '../stores/session'

const props = defineProps<{ familyId: ID }>()

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()

const summary = computed(() => families.myFamilies.find((f) => f.id === props.familyId) ?? null)
const myRole = computed(() => summary.value?.myRole ?? null)
const canApprove = computed(() => myRole.value === 'OWNER' || myRole.value === 'ADMIN')

const members = computed(() => families.membersByFamily[props.familyId] ?? [])
const requests = computed(() => families.joinRequestsByFamily[props.familyId] ?? [])
const pendingRequests = computed(() => requests.value.filter((r) => r.status === 'PENDING'))

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    await families.loadMyFamilies()
    await families.switchToFamily(props.familyId)
    await families.loadMembers(props.familyId)
    if (canApprove.value) {
      await families.loadJoinRequests(props.familyId)
    }
  },
  { immediate: true }
)
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">家庭详情</div>
    </header>

    <AppCard :title="summary?.name ?? '家庭'" :subtitle="`家庭ID：${props.familyId}`">
      <div class="meta">
        <div class="chip">我的角色：{{ summary?.myRole ?? '未知' }}</div>
        <div class="chip">成员数：{{ members.length }}</div>
      </div>
      <div class="actions">
        <button class="btn ghost" type="button" @click="router.push('/join')">邀请他人加入</button>
        <button class="btn" type="button" @click="router.push('/dishes')">去菜品库</button>
      </div>
    </AppCard>

    <AppCard title="成员" subtitle="卡片展示，v0.1 先展示 userId 与角色。">
      <div class="memberList">
        <div v-for="m in members" :key="m.userId" class="member">
          <div class="row">
            <div class="memberName">
              <UserAvatar :user-id="m.userId" :size="22" />
              <span>{{ m.userId }}</span>
            </div>
            <div class="role">{{ m.role }}</div>
          </div>
          <div class="mini">加入时间：{{ m.joinedAt }}</div>
        </div>
        <div v-if="members.length === 0" class="placeholder">暂无成员信息</div>
      </div>
    </AppCard>

    <AppCard
      v-if="canApprove"
      title="待审批申请"
      subtitle="只有加入家庭需要审批；管理员可在这里同意/拒绝。"
    >
      <div class="reqList">
        <div v-for="r in pendingRequests" :key="r.id" class="req">
          <div class="row">
            <div class="name">申请人：{{ r.applicantUserId }}</div>
            <div class="status">{{ r.status }}</div>
          </div>
          <div v-if="r.note" class="note">备注：{{ r.note }}</div>
          <div class="mini">提交时间：{{ r.createdAt }}</div>
          <div class="reqActions">
            <button class="btn ghost" type="button" @click="families.rejectJoinRequest(props.familyId, r.id)">
              拒绝
            </button>
            <button class="btn" type="button" @click="families.approveJoinRequest(props.familyId, r.id)">
              同意
            </button>
          </div>
        </div>
        <div v-if="pendingRequests.length === 0" class="placeholder">暂无待审批申请</div>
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
  background: rgba(0, 0, 0, 0.04);
  border: 1px solid var(--card-border);
  color: var(--text-2);
  font-size: 12px;
  font-weight: 650;
}

.actions {
  margin-top: 12px;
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

.memberList,
.reqList {
  display: grid;
  gap: 10px;
}

.member,
.req {
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.memberName {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 750;
  color: var(--text-1);
}

.role,
.status {
  font-size: 12px;
  color: var(--text-2);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.5);
}

.mini {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-2);
}

.note {
  margin-top: 6px;
  font-size: 13px;
  color: var(--text-1);
}

.reqActions {
  margin-top: 10px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
  padding: 6px 2px;
}
</style>
