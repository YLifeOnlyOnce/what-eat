<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { ID } from '../domain/models'
import { useSessionStore } from '../stores/session'
import { useFamilyStore } from '../stores/family'

const session = useSessionStore()
const families = useFamilyStore()
const router = useRouter()

const showCreate = ref(false)
const createName = ref('')

const currentFamilyName = computed(() => {
  if (!session.currentFamilyId) return null
  const match = families.myFamilies.find((f) => f.id === session.currentFamilyId)
  return match?.name ?? session.currentFamilyId
})

watch(
  () => session.initialized,
  async (ready) => {
    if (!ready) return
    await families.loadMyFamilies()
  },
  { immediate: true }
)

async function onCreateConfirm() {
  if (families.loading) return
  await families.createFamily(createName.value)
  createName.value = ''
  showCreate.value = false
}

async function onOpenFamily(familyId: ID) {
  await families.switchToFamily(familyId)
  await router.push('/calendar')
}
</script>

<template>
  <div class="page">
    <header class="top">
      <div class="title">家庭</div>
      <div class="meta">
        <span class="chip" v-if="session.currentFamilyId">当前家庭：{{ currentFamilyName }}</span>
        <span class="chip muted" v-else>未选择家庭</span>
      </div>
    </header>

    <AppCard title="加入家庭" subtitle="加入家庭是 v0.1 唯一需要审批的流程。">
      <div class="joinRow">
        <div class="joinHint">已有家庭邀请码/ID？提交申请后等待管理员审批。</div>
        <button class="joinBtn" type="button" @click="router.push('/join')">去填写</button>
      </div>
    </AppCard>

    <AppCard title="快速开始" subtitle="v0.1 原型：先完成家庭选择，再进行菜品与日历记录。">
      <EmptyState
        v-if="!session.currentFamilyId"
        title="还没有当前家庭"
        description="先创建家庭或加入家庭（后续任务会实现）。"
        action-text="创建一个家庭"
        @action="showCreate = true"
      />
      <div v-else class="content">
        <div class="hint">已选择家庭后，去「菜品」新增菜，再到「日历」记录计划/实际。</div>
      </div>
    </AppCard>

    <AppCard title="我的家庭" subtitle="卡片方式展示；点击可切换当前家庭。">
      <div v-if="families.errorMessage" class="error">{{ families.errorMessage }}</div>

      <div class="list">
        <button class="familyCard add" type="button" @click="showCreate = true">
          <div class="addIcon">＋</div>
          <div class="addText">创建家庭</div>
        </button>

        <button
          v-for="f in families.myFamilies"
          :key="f.id"
          class="familyCard"
          type="button"
          :class="{ active: session.currentFamilyId === f.id }"
          @click="onOpenFamily(f.id)"
        >
          <div class="row">
            <div class="name">{{ f.name }}</div>
            <div class="role">{{ f.myRole }}</div>
          </div>
          <div class="metaRow">
            <div class="mini">{{ f.memberCount }} 人</div>
            <div class="mini muted">ID: {{ f.id }}</div>
          </div>
        </button>

        <div v-if="!families.loading && families.myFamilies.length === 0" class="placeholder">
          还没有家庭，先创建一个吧。
        </div>
      </div>
    </AppCard>

    <div v-if="showCreate" class="mask" role="dialog" aria-modal="true">
      <div class="sheet">
        <div class="sheetTitle">创建家庭</div>
        <label class="field">
          <div class="label">家庭名称</div>
          <input v-model="createName" class="input" placeholder="例如：我们家" maxlength="20" />
        </label>
        <div class="actions">
          <button class="btn ghost" type="button" @click="showCreate = false">取消</button>
          <button class="btn" type="button" :disabled="!createName.trim()" @click="onCreateConfirm">
            创建并切换
          </button>
        </div>
      </div>
    </div>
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

.content {
  display: grid;
  gap: 8px;
}

.hint {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.placeholder {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.joinRow {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 12px;
  align-items: center;
}

.joinHint {
  color: var(--text-2);
  font-size: 13px;
  line-height: 18px;
}

.joinBtn {
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid var(--brand);
  background: rgba(255, 255, 255, 0.7);
  color: var(--text-1);
  font-weight: 750;
}

.error {
  color: #b42318;
  background: rgba(180, 35, 24, 0.08);
  border: 1px solid rgba(180, 35, 24, 0.18);
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 10px;
  font-size: 13px;
}

.list {
  display: grid;
  gap: 10px;
}

.familyCard {
  text-align: left;
  border-radius: 14px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.7);
  padding: 12px;
}

.familyCard.active {
  border-color: rgba(255, 106, 61, 0.4);
  background: var(--brand-soft);
}

.familyCard.add {
  display: grid;
  place-items: center;
  gap: 6px;
  padding: 16px 12px;
  background: rgba(255, 255, 255, 0.55);
}

.addIcon {
  width: 42px;
  height: 42px;
  border-radius: 14px;
  display: grid;
  place-items: center;
  background: rgba(0, 0, 0, 0.04);
  border: 1px dashed rgba(0, 0, 0, 0.18);
  font-size: 18px;
  color: var(--text-2);
}

.addText {
  font-weight: 650;
  font-size: 13px;
  color: var(--text-1);
}

.row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
}

.name {
  font-weight: 750;
  color: var(--text-1);
}

.role {
  font-size: 12px;
  color: var(--text-2);
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--card-border);
  background: rgba(255, 255, 255, 0.5);
}

.metaRow {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.mini {
  font-size: 12px;
  color: var(--text-1);
}

.mini.muted {
  color: var(--text-2);
}

.mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: grid;
  align-items: end;
  z-index: 80;
}

.sheet {
  background: rgba(255, 255, 255, 0.96);
  border-top-left-radius: 18px;
  border-top-right-radius: 18px;
  padding: 16px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(0, 0, 0, 0.08);
}

.sheetTitle {
  font-size: 16px;
  font-weight: 750;
  color: var(--text-1);
}

.field {
  display: grid;
  gap: 8px;
  margin-top: 14px;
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

.actions {
  margin-top: 14px;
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
