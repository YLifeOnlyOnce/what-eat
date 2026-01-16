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

        // If current family is no longer in "my families" (e.g. removed by admin),
        // clear it to avoid the UI being stuck in an invalid context.
        if (session.currentFamilyId && !this.myFamilies.some((f) => f.id === session.currentFamilyId)) {
          await session.switchFamily(null)
        }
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

      const me = this.myFamilies.find((f) => f.id === familyId) ?? null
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

      const me = this.myFamilies.find((f) => f.id === familyId) ?? null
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

    /**
     * 成员自助退出家庭。
     * v0.1 原型暂不支持“转让创建者/解散家庭”，为避免数据不可控，这里禁止 OWNER 退出。
     */
    async leaveFamily(familyId: ID) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      const members = await familyRepo.listMembers(familyId)
      const me = members.find((m) => m.userId === session.userId) ?? null
      if (!me) return
      if (me.role === 'OWNER') throw new Error('创建者暂不支持退出家庭（后续支持转让/解散）')

      await familyRepo.removeMember(familyId, session.userId)
      await familyRepo.removeFamilyFromUser(session.userId, familyId)

      if (session.currentFamilyId === familyId) {
        await session.switchFamily(null)
      }

      await this.loadMyFamilies()
      await this.loadMembers(familyId)
    },

    /**
     * 管理员/创建者移出成员。
     * 这会把目标用户从成员列表移除，并从目标用户的“我的家庭列表”里移除该家庭。
     */
    async removeMember(familyId: ID, targetUserId: ID) {
      const session = useSessionStore()
      if (!session.userId) throw new Error('未初始化用户信息')

      const me = this.myFamilies.find((f) => f.id === familyId) ?? null
      if (!me || (me.myRole !== 'OWNER' && me.myRole !== 'ADMIN')) throw new Error('无权限移出成员')
      if (targetUserId === session.userId) throw new Error('请使用“退出家庭”')

      const members = await familyRepo.listMembers(familyId)
      const target = members.find((m) => m.userId === targetUserId) ?? null
      if (!target) return
      if (target.role === 'OWNER') throw new Error('不能移出创建者')

      // v0.1：避免“管理员互相移出/移出管理员”导致管理权混乱。
      if (me.myRole === 'ADMIN' && target.role !== 'MEMBER') {
        throw new Error('管理员只能移出普通成员')
      }

      await familyRepo.removeMember(familyId, targetUserId)
      await familyRepo.removeFamilyFromUser(targetUserId, familyId)

      await this.loadMembers(familyId)
      await this.loadMyFamilies()
    },
  },
})
