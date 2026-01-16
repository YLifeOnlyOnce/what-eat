export const STORAGE_PREFIX = 'ew:v1:'

export const STORAGE_KEYS = {
  meta: `${STORAGE_PREFIX}meta`,
  session: `${STORAGE_PREFIX}session`,
  familiesByUser: (userId: string) => `${STORAGE_PREFIX}familiesByUser:${userId}`,
  // Global user profile (v0.1 local profile; in a real backend this would come from the auth/user service).
  userProfile: (userId: string) => `${STORAGE_PREFIX}userProfile:${userId}`,
  family: (familyId: string) => `${STORAGE_PREFIX}family:${familyId}`,
  members: (familyId: string) => `${STORAGE_PREFIX}members:${familyId}`,
  // Family-scoped nickname/alias map: userId -> { alias, updatedAt }.
  memberAliases: (familyId: string) => `${STORAGE_PREFIX}memberAliases:${familyId}`,
  joinRequests: (familyId: string) => `${STORAGE_PREFIX}joinRequests:${familyId}`,
  notifications: (userId: string) => `${STORAGE_PREFIX}notifications:${userId}`,
  dishes: (familyId: string) => `${STORAGE_PREFIX}dishes:${familyId}`,
  days: (familyId: string, yyyyMm: string) => `${STORAGE_PREFIX}days:${familyId}:${yyyyMm}`,
  votes: (familyId: string) => `${STORAGE_PREFIX}votes:${familyId}`,
  voteBallots: (voteId: string) => `${STORAGE_PREFIX}voteBallots:${voteId}`,
  // NOTE: 评分已改为“按 cooked 记录评分”，这里用新的 key，避免与旧的“按菜品一次性评分”数据混淆。
  dishRatings: (familyId: string) => `${STORAGE_PREFIX}ratings:cooked:${familyId}`,
} as const

export const CURRENT_SCHEMA_VERSION = 1 as const
