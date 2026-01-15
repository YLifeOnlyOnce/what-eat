<script setup lang="ts">
import { ref, watch } from 'vue'

import type { Dish, DishCategory } from '../../domain/models'

type DishFormSubmitPayload = {
  name: string
  category: DishCategory
  imageUrl: string
  estimatedCostYuan?: number
  caloriesKcal?: number
  tags?: string[]
}

const props = defineProps<{
  initial?: Partial<Dish> | null
  submitText: string
  loading?: boolean
}>()

const emit = defineEmits<{
  submit: [DishFormSubmitPayload]
}>()

const name = ref('')
const category = ref<DishCategory | ''>('')
const imageUrl = ref('')
const estimatedCostYuan = ref('')
const caloriesKcal = ref('')
const tagsText = ref('')
const formError = ref<string | null>(null)

function tagsToText(tags?: string[]) {
  if (!tags || tags.length === 0) return ''
  return tags.join(', ')
}

watch(
  () => props.initial,
  (initial) => {
    name.value = initial?.name ?? ''
    category.value = initial?.category ?? ''
    imageUrl.value = initial?.imageUrl ?? ''
    estimatedCostYuan.value = initial?.estimatedCostYuan !== undefined ? String(initial.estimatedCostYuan) : ''
    caloriesKcal.value = initial?.caloriesKcal !== undefined ? String(initial.caloriesKcal) : ''
    tagsText.value = tagsToText(initial?.tags)
    formError.value = null
  },
  { immediate: true }
)

function parseTags(text: string): string[] {
  const raw = text
    .split(/[,，；;、\n]/g)
    .map((t) => t.trim())
    .filter(Boolean)

  const unique: string[] = []
  for (const t of raw) {
    if (unique.includes(t)) continue
    unique.push(t)
  }
  return unique
}

function parseOptionalNonNegativeNumber(label: string, value: string): number | undefined {
  const trimmed = value.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  if (Number.isNaN(parsed)) {
    throw new Error(`${label}必须是数字`)
  }
  if (parsed < 0) {
    throw new Error(`${label}不能小于 0`)
  }
  return parsed
}

function onSubmit() {
  if (props.loading) return
  formError.value = null

  try {
    const nextName = name.value.trim()
    if (!nextName) throw new Error('请填写菜品名称')
    if (!category.value) throw new Error('请选择菜品分类')

    const payload: DishFormSubmitPayload = {
      name: nextName,
      category: category.value,
      imageUrl: imageUrl.value.trim(),
      estimatedCostYuan: parseOptionalNonNegativeNumber('预估成本', estimatedCostYuan.value),
      caloriesKcal: parseOptionalNonNegativeNumber('热量', caloriesKcal.value),
      tags: parseTags(tagsText.value),
    }

    emit('submit', payload)
  } catch (error) {
    formError.value = error instanceof Error ? error.message : '提交失败'
  }
}
</script>

<template>
  <form class="form" @submit.prevent="onSubmit">
    <div v-if="formError" class="error" role="alert">{{ formError }}</div>

    <label class="field">
      <div class="label">菜品名称</div>
      <input v-model="name" class="input" placeholder="例如：番茄炒蛋" maxlength="30" />
    </label>

    <label class="field">
      <div class="label">分类</div>
      <select v-model="category" class="select">
        <option value="" disabled>请选择</option>
        <option value="MEAT">荤菜</option>
        <option value="VEG">素菜</option>
        <option value="SOUP">汤</option>
        <option value="OTHER">其他</option>
      </select>
    </label>

    <label class="field">
      <div class="label">Cover image URL (optional)</div>
      <input v-model="imageUrl" class="input" placeholder="e.g. https://..." maxlength="500" />
      <div v-if="imageUrl.trim()" class="coverPreviewWrap">
        <img class="coverPreview" :src="imageUrl.trim()" alt="cover" loading="lazy" />
      </div>
    </label>

    <div class="grid2">
      <label class="field">
        <div class="label">预估成本（元，可选）</div>
        <input v-model="estimatedCostYuan" class="input" inputmode="decimal" placeholder="例如：12" />
      </label>

      <label class="field">
        <div class="label">热量（kcal，可选）</div>
        <input v-model="caloriesKcal" class="input" inputmode="decimal" placeholder="例如：350" />
      </label>
    </div>

    <label class="field">
      <div class="label">标签（可选）</div>
      <input v-model="tagsText" class="input" placeholder="例如：家常、下饭、微辣（支持逗号分隔）" />
      <div class="hint">用于搜索/筛选（v0.1 暂只支持按名称搜索）。</div>
    </label>

    <button class="btn" type="submit" :disabled="!!loading">
      {{ submitText }}
    </button>
  </form>
</template>

<style scoped>
.form {
  display: grid;
  gap: 12px;
}

.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

@media (max-width: 420px) {
  .grid2 {
    grid-template-columns: 1fr;
  }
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

.input,
.select {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--card-border);
  padding: 12px 12px;
  outline: none;
  background: rgba(255, 255, 255, 0.8);
}

.hint {
  font-size: 12px;
  color: var(--text-2);
}

.coverPreviewWrap {
  border-radius: 14px;
  border: 1px solid var(--card-border);
  overflow: hidden;
  background: rgba(0, 0, 0, 0.03);
}

.coverPreview {
  display: block;
  width: 100%;
  height: 160px;
  object-fit: cover;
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

.error {
  color: #b42318;
  background: rgba(180, 35, 24, 0.08);
  border: 1px solid rgba(180, 35, 24, 0.18);
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 13px;
}
</style>
