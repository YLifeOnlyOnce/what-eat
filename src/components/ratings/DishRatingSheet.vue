<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import type { ID, ISODate } from '../../domain/models'
import EmptyState from '../ui/EmptyState.vue'
import { useDishRatingsStore } from '../../stores/dishRatings'
import { useSessionStore } from '../../stores/session'
import StarRating from './StarRating.vue'

const props = defineProps<{
  open: boolean
  dishId: ID | null
  dishName?: string
  dayDishId?: ID | null
  date?: ISODate | null
}>()

const emit = defineEmits<{
  close: []
  saved: []
}>()

const session = useSessionStore()
const ratings = useDishRatingsStore()

const stars = ref<number | null>(null)
const comment = ref('')
const localError = ref<string | null>(null)

const resolvedDishName = computed(() => props.dishName ?? (props.dishId ? `菜品(${props.dishId})` : '未选择菜品'))

function resetForm() {
  stars.value = null
  comment.value = ''
  localError.value = null
}

async function loadMyRating() {
  localError.value = null
  if (!props.dishId || !props.dayDishId || !props.date) {
    resetForm()
    return
  }

  await ratings.ensureLoaded()

  if (!session.userId) {
    resetForm()
    return
  }

  const my = ratings.getMyCookedDishRating(props.dayDishId, session.userId)
  stars.value = my?.stars ?? null
  comment.value = my?.comment ?? ''
}

watch(
  () => props.open,
  async (open) => {
    if (!open) return
    await loadMyRating()
  }
)

watch(
  () => [props.dishId, props.dayDishId, props.date],
  async () => {
    if (!props.open) return
    await loadMyRating()
  }
)

async function onSave() {
  localError.value = null
  if (!props.dishId) {
    localError.value = '请先选择菜品'
    return
  }
  if (!stars.value) {
    localError.value = '请选择星级'
    return
  }

  if (!props.dayDishId || !props.date) {
    localError.value = '请先选择一条做菜记录'
    return
  }

  await ratings.setMyRating({
    dishId: props.dishId,
    dayDishId: props.dayDishId!,
    date: props.date!,
    stars: stars.value,
    comment: comment.value,
  })
  emit('saved')
  emit('close')
}

async function onClear() {
  localError.value = null
  if (!props.dayDishId) return

  const ok = window.confirm('确认清除我对该次做菜的评分吗？')
  if (!ok) return

  await ratings.removeMyRating(props.dayDishId)
  emit('saved')
  emit('close')
}
</script>

<template>
  <div v-if="open" class="mask" role="dialog" aria-modal="true">
    <div class="sheet">
      <header class="header">
        <div class="title">菜品评分</div>
        <button class="close" type="button" @click="$emit('close')">关闭</button>
      </header>

      <div class="content">
        <div class="dishName">{{ resolvedDishName }}</div>
        <div class="hint">每次做菜每人一份评分，可随时修改；不需要审批。</div>

        <EmptyState
          v-if="!session.currentFamilyId"
          title="请先选择家庭"
          description="评分属于家庭域，选择家庭后才能评分。"
          action-text="去选择家庭"
          @action="$emit('close')"
        />

        <div v-else class="form">
          <div class="row">
            <div class="label">星级</div>
            <StarRating v-model="stars" />
          </div>

          <div class="row">
            <div class="label">评价</div>
            <textarea v-model="comment" class="textarea" placeholder="可选，最多 200 字" maxlength="200" rows="3" />
          </div>

          <div v-if="localError" class="error">{{ localError }}</div>
          <div v-if="ratings.errorMessage" class="error">{{ ratings.errorMessage }}</div>

          <div class="actions">
            <button class="btn ghost" type="button" :disabled="ratings.loading" @click="onClear">清除评分</button>
            <button class="btn" type="button" :disabled="ratings.loading" @click="onSave">保存</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.35);
  display: grid;
  align-items: end;
  z-index: 90;
}

.sheet {
  background: rgba(255, 255, 255, 0.96);
  border-top-left-radius: 18px;
  border-top-right-radius: 18px;
  padding: 16px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(0, 0, 0, 0.08);
  max-height: min(78vh, 680px);
  overflow: auto;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.title {
  font-size: 16px;
  font-weight: 800;
  color: var(--text-1);
}

.close {
  height: 34px;
  padding: 0 12px;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  background: rgba(0, 0, 0, 0.03);
  color: var(--text-1);
  font-weight: 650;
}

.content {
  margin-top: 12px;
  display: grid;
  gap: 10px;
}

.dishName {
  font-size: 15px;
  font-weight: 850;
  color: var(--text-1);
}

.hint {
  font-size: 12px;
  color: var(--text-2);
  line-height: 18px;
}

.form {
  display: grid;
  gap: 12px;
}

.row {
  display: grid;
  grid-template-columns: 56px 1fr;
  gap: 12px;
  align-items: center;
}

.label {
  font-size: 12px;
  color: var(--text-2);
  font-weight: 650;
}

.textarea {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  padding: 10px 12px;
  outline: none;
  background: rgba(255, 255, 255, 0.8);
  resize: vertical;
}

.error {
  color: #b42318;
  font-size: 13px;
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
  font-weight: 650;
}

.btn:disabled {
  opacity: 0.55;
}
</style>
