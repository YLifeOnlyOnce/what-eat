<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import DishForm from '../components/dishes/DishForm.vue'
import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import type { Dish, ID } from '../domain/models'
import { useDishesStore } from '../stores/dishes'
import { useSessionStore } from '../stores/session'

const props = defineProps<{ dishId: ID }>()

const router = useRouter()
const session = useSessionStore()
const dishes = useDishesStore()

const canUse = computed(() => !!session.currentFamilyId)
const loading = ref(false)
const errorMessage = ref<string | null>(null)
const dish = ref<Dish | null>(null)

async function loadDish() {
  if (!session.currentFamilyId) return
  loading.value = true
  errorMessage.value = null
  try {
    dish.value = await dishes.getDish(props.dishId)
    if (!dish.value) errorMessage.value = '未找到该菜品'
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '加载失败'
  } finally {
    loading.value = false
  }
}

async function onSubmit(payload: {
  name: string
  category: 'MEAT' | 'VEG' | 'SOUP' | 'OTHER'
  imageUrl: string
  estimatedCostYuan?: number
  caloriesKcal?: number
  tags?: string[]
}) {
  await dishes.updateDish(props.dishId, payload)
  await router.replace(`/dishes/${props.dishId}`)
}

watch(
  () => session.currentFamilyId,
  async (familyId) => {
    if (!familyId) return
    await loadDish()
  },
  { immediate: true }
)

onMounted(async () => {
  if (session.currentFamilyId) await loadDish()
})
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">编辑菜品</div>
    </header>

    <AppCard title="修改信息" subtitle="修改后立即生效，不需要审批。">
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="菜品库属于家庭域，选择家庭后才能编辑菜品。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />

      <div v-else-if="loading" class="placeholder">加载中…</div>

      <EmptyState
        v-else-if="!dish"
        title="未找到菜品"
        :description="errorMessage ?? '请返回列表重试'"
        action-text="返回详情"
        @action="router.push(`/dishes/${props.dishId}`)"
      />

      <div v-else>
        <DishForm :initial="dish" :loading="dishes.loading" submit-text="保存修改" @submit="onSubmit" />
        <div v-if="dishes.errorMessage" class="belowError">{{ dishes.errorMessage }}</div>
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

.placeholder {
  color: var(--text-2);
  font-size: 13px;
}

.belowError {
  margin-top: 10px;
  color: #b42318;
  font-size: 13px;
}
</style>
