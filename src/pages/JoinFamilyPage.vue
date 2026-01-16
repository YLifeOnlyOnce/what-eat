<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import AppCard from '../components/ui/AppCard.vue'
import { useUserLabel } from '../composables/useUserLabel'
import { useFamilyStore } from '../stores/family'
import { useNotificationStore } from '../stores/notifications'
import { useSessionStore } from '../stores/session'

const router = useRouter()
const session = useSessionStore()
const families = useFamilyStore()
const notifications = useNotificationStore()
const { label: userLabel, ensureLoaded: ensureUserLabelsLoaded } = useUserLabel()

const currentUserLabel = computed(() => {
  if (!session.userId) return '-'
  // Join page is not a "family context" page, so it should show global display name fallback.
  return userLabel(session.userId, { familyId: null, markMe: false })
})

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    if (!session.userId) return
    await ensureUserLabelsLoaded([session.userId], null)
  },
  { immediate: true }
)

const familyCode = ref('')
const note = ref('')

const canSubmit = computed(() => familyCode.value.trim().length > 0 && !families.loading)

const submitResult = ref<null | { status: 'ok'; requestId: string } | { status: 'error'; message: string }>(null)

async function onSubmit() {
  submitResult.value = null
  try {
    const request = await families.createJoinRequest(familyCode.value, note.value)
    submitResult.value = { status: 'ok', requestId: request.id }
    await notifications.refreshUnreadCount()
  } catch (error) {
    submitResult.value = { status: 'error', message: error instanceof Error ? error.message : '提交失败' }
  }
}
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">加入家庭</div>
    </header>

    <AppCard title="填写邀请码/ID" subtitle="v0.1：仅加入家庭需要管理员审批，其他操作无需审批。">
      <div class="form">
        <label class="field">
          <div class="label">家庭邀请码/ID</div>
          <input v-model="familyCode" class="input" placeholder="例如：fam_xxx" />
        </label>
        <label class="field">
          <div class="label">备注（可选）</div>
          <input v-model="note" class="input" placeholder="例如：我是小明" maxlength="20" />
        </label>
        <button class="btn" type="button" :disabled="!canSubmit" @click="onSubmit">提交申请</button>
      </div>

      <div v-if="submitResult?.status === 'ok'" class="result ok">
        已提交申请（待审批）。申请单号：{{ submitResult.requestId }}
      </div>
      <div v-if="submitResult?.status === 'error'" class="result err">
        {{ submitResult.message }}
      </div>
    </AppCard>

    <AppCard title="当前状态" subtitle="申请提交后，请等待家庭管理员审批。">
      <div class="meta">
        <div class="chip">当前用户：{{ currentUserLabel }}</div>
        <div class="chip">当前家庭：{{ session.currentFamilyId ?? '未选择' }}</div>
      </div>
      <div class="hint">审批结果会以站内通知的方式发送到「通知」里。</div>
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
}

.btn {
  padding: 12px 12px;
  border-radius: 12px;
  border: 1px solid var(--brand);
  background: var(--brand);
  color: #fff;
  font-weight: 750;
}

.btn:disabled {
  opacity: 0.55;
}

.result {
  margin-top: 12px;
  border-radius: 12px;
  padding: 10px 12px;
  border: 1px solid var(--card-border);
  font-size: 13px;
  line-height: 18px;
}

.result.ok {
  background: rgba(34, 197, 94, 0.08);
  border-color: rgba(34, 197, 94, 0.2);
  color: rgba(13, 59, 29, 0.9);
}

.result.err {
  background: rgba(180, 35, 24, 0.08);
  border-color: rgba(180, 35, 24, 0.2);
  color: rgba(90, 16, 12, 0.92);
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

.hint {
  margin-top: 10px;
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}
</style>
