<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { showConfirmDialog, showFailToast, showSuccessToast } from 'vant'

import AppCard from '../components/ui/AppCard.vue'
import UserAvatar from '../components/ui/UserAvatar.vue'
import { useUserLabel } from '../composables/useUserLabel'
import type { FamilyMember, ID } from '../domain/models'
import { useFamilyStore } from '../stores/family'
import { useMemberAliasStore } from '../stores/memberAliases'
import { useSessionStore } from '../stores/session'
import { familyRoleLabel } from '../utils/familyRole'

const props = defineProps<{ familyId: ID }>()

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const aliases = useMemberAliasStore()
const { label: userLabel, ensureLoaded: ensureUserLabelsLoaded } = useUserLabel()

const myAliasInput = ref('')
const savingAlias = ref(false)
const leaving = ref(false)
const removingUserId = ref<string | null>(null)

const summary = computed(() => families.myFamilies.find((f) => f.id === props.familyId) ?? null)
const myRole = computed(() => summary.value?.myRole ?? null)
const canApprove = computed(() => myRole.value === 'OWNER' || myRole.value === 'ADMIN')

const members = computed(() => families.membersByFamily[props.familyId] ?? [])
const requests = computed(() => families.joinRequestsByFamily[props.familyId] ?? [])
const pendingRequests = computed(() => requests.value.filter((r) => r.status === 'PENDING'))

const myAlias = computed(() => {
  if (!session.userId) return ''
  return (aliases.aliasesByFamily[props.familyId]?.[session.userId]?.alias ?? '').trim()
})

const canLeave = computed(() => {
  // v0.1：创建者暂不支持退出（需要先转让/解散，后续完善）。
  return !!session.userId && myRole.value !== 'OWNER'
})

function canRemoveMember(m: FamilyMember): boolean {
  if (!session.userId) return false
  if (m.userId === session.userId) return false
  if (!myRole.value) return false

  if (myRole.value === 'OWNER') {
    return m.role !== 'OWNER'
  }

  if (myRole.value === 'ADMIN') {
    // v0.1：管理员只能移出普通成员，避免互相移出/移出管理员。
    return m.role === 'MEMBER'
  }

  return false
}

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    await families.loadMyFamilies()
    await families.switchToFamily(props.familyId)
    await families.loadMembers(props.familyId)
    await ensureUserLabelsLoaded(members.value.map((m) => m.userId), props.familyId)

    myAliasInput.value = myAlias.value

    if (canApprove.value) {
      await families.loadJoinRequests(props.familyId)
      await ensureUserLabelsLoaded(pendingRequests.value.map((r) => r.applicantUserId), props.familyId)
    }
  },
  { immediate: true }
)

async function saveMyAlias() {
  if (!session.userId) return
  if (savingAlias.value) return
  savingAlias.value = true
  try {
    await aliases.setMyAlias(props.familyId, myAliasInput.value)
  } finally {
    savingAlias.value = false
  }
}

async function clearMyAlias() {
  myAliasInput.value = ''
  await saveMyAlias()
}

async function confirmLeaveFamily() {
  if (!session.userId) return
  if (leaving.value) return

  const familyName = summary.value?.name ?? props.familyId

  try {
    await showConfirmDialog({
      title: '退出家庭',
      message: `确定要退出「${familyName}」吗？退出后如需回来，需要重新申请加入。`,
      confirmButtonText: '确认退出',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  leaving.value = true
  try {
    await families.leaveFamily(props.familyId)
    showSuccessToast('已退出家庭')
    router.replace('/families')
  } catch (error) {
    const msg = error instanceof Error ? error.message : '退出失败'
    showFailToast(msg)
  } finally {
    leaving.value = false
  }
}

async function confirmRemoveMember(m: FamilyMember) {
  if (!canRemoveMember(m)) return
  if (removingUserId.value) return

  const familyName = summary.value?.name ?? props.familyId
  const memberName = userLabel(m.userId, { familyId: props.familyId, markMe: false })

  try {
    await showConfirmDialog({
      title: '移出成员',
      message: `确定要将「${memberName}」移出「${familyName}」吗？`,
      confirmButtonText: '确认移出',
      cancelButtonText: '取消',
    })
  } catch {
    return
  }

  removingUserId.value = m.userId
  try {
    await families.removeMember(props.familyId, m.userId)
    showSuccessToast('已移出')
  } catch (error) {
    const msg = error instanceof Error ? error.message : '移出失败'
    showFailToast(msg)
  } finally {
    removingUserId.value = null
  }
}
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">&lt;</button>
      <div class="title">家庭详情</div>
    </header>

    <AppCard :title="summary?.name ?? '家庭'" :subtitle="`家庭ID：${props.familyId}`">
      <div class="meta">
        <div class="chip">我的角色：{{ familyRoleLabel(summary?.myRole ?? null) }}</div>
        <div class="chip">成员数：{{ members.length }}</div>
      </div>
      <div class="actions">
        <button class="btn ghost" type="button" @click="router.push('/join')">邀请他人加入</button>
        <button class="btn" type="button" @click="router.push('/dishes')">去菜品库</button>
      </div>
    </AppCard>

    <AppCard title="成员" subtitle="成员展示优先级：家庭内昵称 > 全局名称 > userId（兜底）。">
      <div class="memberList">
        <div v-for="m in members" :key="m.userId" class="member">
          <div class="row">
            <div class="memberName">
              <UserAvatar :user-id="m.userId" :size="22" />
              <span class="nameText">{{ userLabel(m.userId, { familyId: props.familyId }) }}</span>
            </div>

            <div class="right">
              <div class="memberRole">{{ familyRoleLabel(m.role) }}</div>
              <button
                v-if="canRemoveMember(m)"
                class="weakBtn danger"
                type="button"
                :disabled="removingUserId === m.userId"
                @click="confirmRemoveMember(m)"
              >
                移出
              </button>
            </div>
          </div>

          <div v-if="m.userId === session.userId" class="aliasEditor">
            <input v-model="myAliasInput" class="input" placeholder="家庭内昵称（只在当前家庭生效）" />
            <button class="btn small" type="button" :disabled="savingAlias" @click="saveMyAlias">保存</button>
            <button class="btn ghost small" type="button" :disabled="savingAlias" @click="clearMyAlias">清空</button>
          </div>

          <div class="mini">加入时间：{{ m.joinedAt }}</div>
        </div>
        <div v-if="members.length === 0" class="placeholder">暂无成员信息</div>

        <div class="dangerZone">
          <button class="weakBtn" type="button" :disabled="!canLeave || leaving" @click="confirmLeaveFamily">
            退出家庭
          </button>
          <div v-if="!canLeave" class="dangerHint">创建者暂不支持退出（后续会支持转让/解散）。</div>
        </div>
      </div>
    </AppCard>

    <AppCard v-if="canApprove" title="待审批申请" subtitle="只有加入家庭需要审批；管理员可在这里同意/拒绝。">
      <div class="reqList">
        <div v-for="r in pendingRequests" :key="r.id" class="req">
          <div class="row">
            <div class="name">申请人：{{ userLabel(r.applicantUserId, { familyId: props.familyId }) }}</div>
            <div class="status">{{ r.status }}</div>
          </div>
          <div v-if="r.note" class="mini">备注：{{ r.note }}</div>
          <div class="mini">申请时间：{{ r.createdAt }}</div>
          <div class="reqActions">
            <button class="btn ghost" type="button" @click="families.rejectJoinRequest(props.familyId, r.id)">拒绝</button>
            <button class="btn" type="button" @click="families.approveJoinRequest(props.familyId, r.id)">同意</button>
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
  font-weight: 900;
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

.btn.small {
  padding: 8px 10px;
  border-radius: 10px;
  font-size: 13px;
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
  min-width: 0;
}

.nameText {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.role {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 650;
  white-space: nowrap;
}

.memberRole {
  font-size: 12px;
  color: var(--text-2);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.5);
}

.aliasEditor {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 8px;
  margin-top: 10px;
}

.input {
  height: 38px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.8);
  padding: 0 12px;
  font-size: 14px;
  color: var(--text-1);
}

.mini {
  margin-top: 8px;
  font-size: 12px;
  line-height: 16px;
  color: var(--text-2);
}

.reqActions {
  margin-top: 10px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.placeholder {
  padding: 8px 0;
  font-size: 13px;
  color: var(--text-2);
  text-align: center;
}

.weakBtn {
  border: none;
  background: transparent;
  color: rgba(0, 0, 0, 0.38);
  font-size: 12px;
  padding: 4px 6px;
}

.weakBtn.danger {
  color: rgba(220, 0, 0, 0.5);
}

.weakBtn:disabled {
  opacity: 0.5;
}

.dangerZone {
  margin-top: 8px;
  padding-top: 10px;
  border-top: 1px dashed var(--card-border);
  display: grid;
  gap: 6px;
  justify-items: start;
}

.dangerHint {
  font-size: 12px;
  color: var(--text-2);
}
</style>
