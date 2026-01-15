export const STORAGE_PREFIX = 'ew:v1:'

export const STORAGE_KEYS = {
  meta: `${STORAGE_PREFIX}meta`,
  session: `${STORAGE_PREFIX}session`,
  familiesByUser: (userId: string) => `${STORAGE_PREFIX}familiesByUser:${userId}`,
  family: (familyId: string) => `${STORAGE_PREFIX}family:${familyId}`,
  members: (familyId: string) => `${STORAGE_PREFIX}members:${familyId}`,
  joinRequests: (familyId: string) => `${STORAGE_PREFIX}joinRequests:${familyId}`,
  notifications: (userId: string) => `${STORAGE_PREFIX}notifications:${userId}`,
  dishes: (familyId: string) => `${STORAGE_PREFIX}dishes:${familyId}`,
  days: (familyId: string, yyyyMm: string) => `${STORAGE_PREFIX}days:${familyId}:${yyyyMm}`,
  votes: (familyId: string) => `${STORAGE_PREFIX}votes:${familyId}`,
  voteBallots: (voteId: string) => `${STORAGE_PREFIX}voteBallots:${voteId}`,
  dishRatings: (familyId: string) => `${STORAGE_PREFIX}ratings:dish:${familyId}`,
} as const

export const CURRENT_SCHEMA_VERSION = 1 as const
