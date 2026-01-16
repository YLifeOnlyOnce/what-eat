import { createRouter, createWebHistory } from 'vue-router'

import CalendarPage from '../pages/CalendarPage.vue'
import DayDetailPage from '../pages/DayDetailPage.vue'
import DishCreatePage from '../pages/DishCreatePage.vue'
import DishDetailPage from '../pages/DishDetailPage.vue'
import DishEditPage from '../pages/DishEditPage.vue'
import DishesPage from '../pages/DishesPage.vue'
import FamilySelectPage from '../pages/FamilySelectPage.vue'
import FamilyDetailPage from '../pages/FamilyDetailPage.vue'
import HomePage from '../pages/HomePage.vue'
import JoinFamilyPage from '../pages/JoinFamilyPage.vue'
import NotificationsPage from '../pages/NotificationsPage.vue'
import SettingsPage from '../pages/SettingsPage.vue'
import VoteCreatePage from '../pages/VoteCreatePage.vue'
import VoteDetailPage from '../pages/VoteDetailPage.vue'
import VotesPage from '../pages/VotesPage.vue'

export const routes = [
  { path: '/', name: 'home', component: HomePage },
  { path: '/families', name: 'familySelect', component: FamilySelectPage },
  { path: '/join', name: 'join', component: JoinFamilyPage },
  { path: '/family/:familyId', name: 'family', component: FamilyDetailPage, props: true },
  { path: '/dishes', name: 'dishes', component: DishesPage },
  { path: '/dishes/new', name: 'dishNew', component: DishCreatePage },
  { path: '/dishes/:dishId', name: 'dishDetail', component: DishDetailPage, props: true },
  { path: '/dishes/:dishId/edit', name: 'dishEdit', component: DishEditPage, props: true },
  { path: '/calendar', name: 'calendar', component: CalendarPage },
  { path: '/calendar/:date', name: 'dayDetail', component: DayDetailPage, props: true },
  { path: '/votes', name: 'votes', component: VotesPage },
  { path: '/votes/new', name: 'voteNew', component: VoteCreatePage },
  { path: '/votes/:voteId', name: 'voteDetail', component: VoteDetailPage, props: true },
  { path: '/notifications', name: 'notifications', component: NotificationsPage },
  { path: '/settings', name: 'settings', component: SettingsPage },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})
