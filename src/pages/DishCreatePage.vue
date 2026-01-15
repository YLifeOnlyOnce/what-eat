<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'

import DishForm from '../components/dishes/DishForm.vue'
import AppCard from '../components/ui/AppCard.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import { useDishesStore } from '../stores/dishes'
import { useSessionStore } from '../stores/session'

const router = useRouter()
const session = useSessionStore()
const dishes = useDishesStore()

const canUse = computed(() => !!session.currentFamilyId)

async function onSubmit(payload: {
  name: string
  category: 'MEAT' | 'VEG' | 'SOUP' | 'OTHER'
  imageUrl: string
  estimatedCostYuan?: number
  caloriesKcal?: number
  tags?: string[]
}) {
  const id = await dishes.createDish(payload)
  await router.replace(`/dishes/${id}`)
}
</script>

<template>
  <div class="page">
    <header class="top">
      <button class="back" type="button" @click="router.back()">←</button>
      <div class="title">新增菜品</div>
    </header>

    <AppCard title="基本信息" subtitle="菜品上新不需要审批；创建后可随时编辑或归档。">
      <EmptyState
        v-if="!canUse"
        title="请先选择家庭"
        description="菜品库属于家庭域，选择家庭后才能新增菜品。"
        action-text="去选择家庭"
        @action="router.push('/')"
      />
      <div v-else>
        <DishForm :loading="dishes.loading" submit-text="创建菜品" @submit="onSubmit" />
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

.belowError {
  margin-top: 10px;
  color: #b42318;
  font-size: 13px;
}
</style>
