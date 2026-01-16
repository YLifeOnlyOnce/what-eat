<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { Button as VanButton, Grid as VanGrid, GridItem as VanGridItem, Image as VanImage, Popup as VanPopup } from 'vant'

import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import UserAvatar from '../components/ui/UserAvatar.vue'
import { useUserLabel } from '../composables/useUserLabel'
import { useSessionStore } from '../stores/session'
import { useUserProfileStore } from '../stores/userProfiles'
import { avatarOptions, resolveAvatarUrl } from '../utils/avatarCatalog'

const router = useRouter()
const session = useSessionStore()
const profiles = useUserProfileStore()
const { label: userLabel, ensureLoaded: ensureUserLabelsLoaded } = useUserLabel()

const displayNameInput = ref('')
const savingName = ref(false)
const savingAvatar = ref(false)

const showAvatarPicker = ref(false)
const pendingAvatarId = ref<string | null>(null)

const currentUserLabel = computed(() => {
  if (!session.userId) return '-'
  // Settings page shows global display name (no family alias override) + fallback to userId.
  return userLabel(session.userId, { familyId: null, markMe: false })
})

const myAvatarId = computed(() => {
  if (!session.userId) return null
  return profiles.resolveAvatarId(session.userId)
})

const pendingAvatarUrl = computed(() => resolveAvatarUrl(pendingAvatarId.value))

const avatarHint = computed(() => {
  return myAvatarId.value ? '已选择' : '默认'
})

const canConfirmAvatar = computed(() => {
  // Only allow confirm when selection changed.
  return pendingAvatarId.value !== myAvatarId.value
})

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    if (!session.userId) return
    await ensureUserLabelsLoaded([session.userId], null)
    await profiles.loadProfiles([session.userId])
    displayNameInput.value = profiles.resolveDisplayName(session.userId) ?? ''
  },
  { immediate: true }
)

async function saveName() {
  if (!session.userId) return
  if (savingName.value) return
  savingName.value = true
  try {
    await profiles.setMyDisplayName(displayNameInput.value)
  } finally {
    savingName.value = false
  }
}

async function clearName() {
  displayNameInput.value = ''
  await saveName()
}

async function setAvatar(avatarId: string | null) {
  if (!session.userId) return
  if (savingAvatar.value) return
  savingAvatar.value = true
  try {
    await profiles.setMyAvatarId(avatarId)
  } finally {
    savingAvatar.value = false
  }
}

function openAvatarPicker() {
  pendingAvatarId.value = myAvatarId.value
  showAvatarPicker.value = true
}

function cancelAvatarPicker() {
  showAvatarPicker.value = false
  pendingAvatarId.value = null
}

async function confirmAvatarPicker() {
  if (!canConfirmAvatar.value) {
    showAvatarPicker.value = false
    return
  }
  await setAvatar(pendingAvatarId.value)
  showAvatarPicker.value = false
}
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">&lt;</button>
      <div class="title">个人设置</div>
    </header>

    <AppCard title="个人信息" subtitle="全局名称用于跨家庭展示；若在某个家庭设置了家庭内昵称，则会优先生效。">
      <EmptyState v-if="!session.initialized" title="加载中" description="初始化会话中..." />

      <div v-else class="content">
        <div class="row">
          <div class="label">当前用户</div>
          <div class="me">
            <UserAvatar v-if="session.userId" :user-id="session.userId" :size="28" />
            <div class="value">{{ currentUserLabel }}</div>
          </div>
        </div>

        <label class="field">
          <div class="label">全局名称</div>
          <input v-model="displayNameInput" class="input" placeholder="例如：张三" maxlength="20" />
          <div class="hint">不填写则回退显示 userId；家庭内昵称请到「家庭详情」里设置。</div>
        </label>

        <div class="actions">
          <button class="btn ghost" type="button" :disabled="savingName" @click="clearName">清空</button>
          <button class="btn" type="button" :disabled="savingName" @click="saveName">保存</button>
        </div>
      </div>
    </AppCard>

    <AppCard title="头像" subtitle="通过弹窗选择并确认；会在成员列表、通知等位置统一展示。">
      <EmptyState v-if="!session.initialized" title="加载中" description="初始化会话中..." />

      <div v-else class="avatarSection">
        <div class="row">
          <div class="label">当前头像</div>
          <div class="me">
            <UserAvatar v-if="session.userId" :user-id="session.userId" :size="40"   :disabled="savingAvatar" @click="openAvatarPicker"/>
            <div class="hintInline">{{ avatarHint }}</div>
          </div>
        </div>

        <VanPopup
          v-model:show="showAvatarPicker"
          position="bottom"
          round
          safe-area-inset-bottom
          :close-on-click-overlay="false"
        >
          <div class="picker">
            <div class="pickerHeader">
              <VanButton size="small" type="default" plain :disabled="savingAvatar" @click="cancelAvatarPicker">取消</VanButton>
              <div class="pickerTitle">选择头像</div>
              <VanButton
                size="small"
                type="primary"
                :loading="savingAvatar"
                :disabled="savingAvatar || !canConfirmAvatar"
                @click="confirmAvatarPicker"
              >
                确认
              </VanButton>
            </div>

            <div class="pickerPreview">
              <div class="previewLeft">
                <div v-if="pendingAvatarUrl" class="previewImgWrap">
                  <VanImage :src="pendingAvatarUrl" width="48" height="48" fit="cover" />
                </div>
                <UserAvatar v-else-if="session.userId" :user-id="session.userId" :size="48" />
                <div class="previewText">{{ pendingAvatarId ? '已选择' : '默认' }}</div>
              </div>

              <VanButton size="small" type="default" plain :disabled="savingAvatar" @click="pendingAvatarId = null">
                恢复默认
              </VanButton>
            </div>

            <div class="pickerGrid">
              <VanGrid :column-num="5" :gutter="10">
                <VanGridItem v-for="a in avatarOptions" :key="a.id" @click="pendingAvatarId = a.id">
                  <div class="avatarOption" :class="{ selected: a.id === pendingAvatarId }">
                    <VanImage class="avatarImg" :src="a.url" width="44" height="44" fit="cover" />
                  </div>
                </VanGridItem>
              </VanGrid>
            </div>
          </div>
        </VanPopup>
      </div>
    </AppCard>

    <AppCard title="说明" subtitle="昵称优先级">
      <div class="help">
        <div class="line">1) 家庭内昵称（family alias）</div>
        <div class="line">2) 全局名称（global display name）</div>
        <div class="line">3) userId（兜底）</div>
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

.content {
  display: grid;
  gap: 12px;
}

.row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: center;
}

.me {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.label {
  font-size: 13px;
  color: var(--text-2);
}

.value {
  font-size: 13px;
  color: var(--text-1);
  font-weight: 750;
}

.field {
  display: grid;
  gap: 6px;
}

.input {
  height: 40px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.8);
  padding: 0 12px;
  font-size: 14px;
  color: var(--text-1);
}

.hint {
  font-size: 12px;
  line-height: 16px;
  color: var(--text-2);
}

.hintInline {
  font-size: 12px;
  line-height: 16px;
  color: var(--text-2);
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

.avatarSection {
  display: grid;
  gap: 12px;
}

.avatarActions {
  display: flex;
  justify-content: flex-end;
}

.picker {
  padding: 12px 12px calc(12px + env(safe-area-inset-bottom));
  display: grid;
  gap: 12px;
}

.pickerHeader {
  display: grid;
  grid-template-columns: 80px 1fr 80px;
  align-items: center;
  gap: 10px;
}

.pickerTitle {
  text-align: center;
  font-size: 15px;
  font-weight: 750;
  color: var(--text-1);
}

.pickerPreview {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.previewLeft {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.previewImgWrap {
  width: 48px;
  height: 48px;
  border-radius: 999px;
  overflow: hidden;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
}

.previewText {
  font-size: 12px;
  color: var(--text-2);
}

.pickerGrid {
  max-height: 340px;
  overflow: auto;
}

.avatarOption {
  width: 48px;
  height: 48px;
  border-radius: 999px;
  overflow: hidden;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.avatarOption.selected {
  border-color: var(--brand);
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.04);
}

.avatarImg {
  border-radius: 999px;
}

.help {
  display: grid;
  gap: 6px;
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}
</style>
