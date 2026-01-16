import type { FamilyRole } from '../domain/models'

export function familyRoleLabel(role?: FamilyRole | null): string {
  switch (role) {
    case 'OWNER':
      return '创建者'
    case 'ADMIN':
      return '管理员'
    case 'MEMBER':
      return '成员'
    default:
      return '-'
  }
}

