export type ID = string
export type ISODateTime = string
export type ISODate = `${number}-${number}-${number}`

export type FamilyRole = 'OWNER' | 'ADMIN' | 'MEMBER'

export type Family = {
  id: ID
  name: string
  createdAt: ISODateTime
  ownerUserId: ID
}

export type FamilyMember = {
  familyId: ID
  userId: ID
  role: FamilyRole
  joinedAt: ISODateTime
}

export type FamilySummary = {
  id: ID
  name: string
  myRole: FamilyRole
  memberCount: number
}

export type DishStatus = 'ACTIVE' | 'ARCHIVED'
export type DishCategory = 'MEAT' | 'VEG' | 'SOUP' | 'OTHER'

export type Dish = {
  id: ID
  familyId: ID
  name: string
  category: DishCategory
  status: DishStatus
  createdAt: ISODateTime
  archivedAt?: ISODateTime
  estimatedCostYuan?: number
  caloriesKcal?: number
  tags?: string[]
  imageUrl?: string
}

export type StarRating = 1 | 2 | 3 | 4 | 5

export type DishRating = {
  id: ID
  familyId: ID
  dishId: ID
  userId: ID
  // 评分是“按次”的：对应 cooked 的那条 DayDish 记录（不是菜品一次性评分）。
  dayDishId: ID
  // cooked 所属日期（用于在菜品详情里回溯“哪天做的这次”）。
  date: ISODate
  stars: StarRating
  comment?: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type DayDishType = 'PLANNED' | 'COOKED'
export type DayDishSource = 'MANUAL' | 'VOTE'

export type DayDish = {
  id: ID
  dishId: ID
  type: DayDishType
  source?: DayDishSource
  sourceVoteId?: ID
  cookedByUserIds?: ID[]
  createdAt: ISODateTime
}

export type DayRecord = {
  id: ID
  familyId: ID
  date: ISODate
  planned: DayDish[]
  cooked: DayDish[]
  votePlanSourceVoteId?: ID
  votePlanGeneratedAt?: ISODateTime
  votePlanAdjusted?: boolean
  notes?: string
  createdAt: ISODateTime
  updatedAt: ISODateTime
}

export type VoteStatus = 'OPEN' | 'CLOSED'

export type Vote = {
  id: ID
  familyId: ID
  targetDate: ISODate
  status: VoteStatus
  deadlineAt: ISODateTime
  createdByUserId: ID
  createdAt: ISODateTime
  closedAt?: ISODateTime
}

export type VoteOption = {
  id: ID
  voteId: ID
  dishId: ID
}

export type VoteBallot = {
  id: ID
  voteId: ID
  userId: ID
  optionIds: ID[]
  createdAt: ISODateTime
}

export type JoinRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export type JoinRequest = {
  id: ID
  familyId: ID
  applicantUserId: ID
  note?: string
  status: JoinRequestStatus
  createdAt: ISODateTime
  resolvedAt?: ISODateTime
}

export type NotificationType =
  | 'FAMILY_JOIN_REQUEST_CREATED'
  | 'FAMILY_JOIN_REQUEST_APPROVED'
  | 'FAMILY_JOIN_REQUEST_REJECTED'
  | 'DISH_CREATED'
  | 'VOTE_OPENED'
  | 'VOTE_CLOSED'
  | 'VOTE_RESULT_PUBLISHED'

export type Notification = {
  id: ID
  userId: ID
  type: NotificationType
  title: string
  createdAt: ISODateTime
  readAt: ISODateTime | null
  // Soft delete (user-scoped): keep record for possible restore/audit; hide from default lists.
  deletedAt: ISODateTime | null
  payload: Record<string, unknown>
}
