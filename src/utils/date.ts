import type { ISODate } from '../domain/models'

export function toLocalISODate(date: Date): ISODate {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}` as ISODate
}

export function isCreatedToday(createdAtISO: string, now = new Date()): boolean {
  const createdAt = new Date(createdAtISO)
  if (Number.isNaN(createdAt.getTime())) return false
  return toLocalISODate(createdAt) === toLocalISODate(now)
}
