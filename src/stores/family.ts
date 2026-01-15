import { defineStore } from 'pinia'

import type { FamilyMember, FamilySummary, ID, JoinRequest } from '../domain/models'
import { familyRepo } from '../services/repositories/familyRepo'
import { joinRequestRepo } from '../services/repositories/joinRequestRepo'
import { notificationRepo } from '../services/repositories/notificationRepo'
import { useSessionStore } from './session'

export const useFamilyStore = defineStore('family', {
  state: () => ({
    loading: false,
    myFamilies: [] as FamilySummary[],
    membersByFamily: {} as Record<ID, FamilyMember[]>,
    joinRequestsByFamily: {} as Record<ID, JoinRequest[]>,
    errorMessage: null as string | null,
  }),

  actions: {
    async loadMyFamilies() {
      const session = useSessionStore()
      if (!session.userId) return

      this.loading = true
      this.errorMessage = null
      try {
        this.myFamilies = await familyRepo.listMyFamilies(session.userId)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async createFamily(name: string) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      this.loading = true
      this.errorMessage = null
      try {
        const { family } = await familyRepo.createFamily(session.userId, { name })
        await session.switchFamily(family.id)
        await this.loadMyFamilies()
        return family.id
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '创建失败'
        throw error
      } finally {
        this.loading = false
      }
    },

    async switchToFamily(familyId: ID) {
      const session = useSessionStore()
      await session.switchFamily(familyId)
    },

    async loadMembers(familyId: ID) {
      this.loading = true
      this.errorMessage = null
      try {
        this.membersByFamily[familyId] = await familyRepo.listMembers(familyId)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async loadJoinRequests(familyId: ID) {
      this.loading = true
      this.errorMessage = null
      try {
        this.joinRequestsByFamily[familyId] = await joinRequestRepo.listJoinRequests(familyId)
      } catch (error) {
        this.errorMessage = error instanceof Error ? error.message : '加载失败'
      } finally {
        this.loading = false
      }
    },

    async createJoinRequest(familyCode: string, note?: string) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      const familyId = familyCode.trim()
      if (!familyId) throw new Error('请输入家庭邀请码/ID')

      const family = await familyRepo.getFamily(familyId)
      if (!family) throw new Error('找不到该家庭，请检查邀请码/ID')

      const request = await joinRequestRepo.createJoinRequest({
        familyId,
        applicantUserId: session.userId,
        note,
      })

      const members = await familyRepo.listMembers(familyId)
      const adminUserIds = members
        .filter((m) => m.role === 'OWNER' || m.role === 'ADMIN')
        .map((m) => m.userId)

      await Promise.all(
        adminUserIds.map((adminUserId) =>
          notificationRepo.create(adminUserId, {
            type: 'FAMILY_JOIN_REQUEST_CREATED',
            title: `有人申请加入「${family.name}」`,
            payload: { familyId, requestId: request.id },
          })
        )
      )

      return request
    },

    async approveJoinRequest(familyId: ID, requestId: ID) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      const me = this.myFamilies.find((f) => f.id === familyId)
      if (!me || (me.myRole !== 'OWNER' && me.myRole !== 'ADMIN')) throw new Error('无权限审批')

      const updated = await joinRequestRepo.setStatus(familyId, requestId, 'APPROVED')
      await familyRepo.addMember(familyId, updated.applicantUserId, 'MEMBER')
      await familyRepo.addFamilyToUser(updated.applicantUserId, familyId)

      const family = await familyRepo.getFamily(familyId)
      await notificationRepo.create(updated.applicantUserId, {
        type: 'FAMILY_JOIN_REQUEST_APPROVED',
        title: `你已加入「${family?.name ?? familyId}」`,
        payload: { familyId, requestId: updated.id },
      })

      await this.loadMembers(familyId)
      await this.loadJoinRequests(familyId)
    },

    async rejectJoinRequest(familyId: ID, requestId: ID) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      const me = this.myFamilies.find((f) => f.id === familyId)
      if (!me || (me.myRole !== 'OWNER' && me.myRole !== 'ADMIN')) throw new Error('无权限审批')

      const updated = await joinRequestRepo.setStatus(familyId, requestId, 'REJECTED')

      const family = await familyRepo.getFamily(familyId)
      await notificationRepo.create(updated.applicantUserId, {
        type: 'FAMILY_JOIN_REQUEST_REJECTED',
        title: `你的加入申请被拒绝（「${family?.name ?? familyId}」）`,
        payload: { familyId, requestId: updated.id },
      })

      await this.loadJoinRequests(familyId)
    },
  },
})
