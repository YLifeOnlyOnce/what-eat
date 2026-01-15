import type { ISODate } from '../domain/models'
import { toLocalISODate } from './date'

export type YearMonth = `${number}-${number}`

export type CalendarCell = {
  date: ISODate
  inMonth: boolean
  isToday: boolean
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function toYearMonth(date: Date): YearMonth {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}` as YearMonth
}

export function yearMonthToLabel(yyyyMm: string): string {
  const date = parseYearMonthAsDate(yyyyMm)
  if (!date) return yyyyMm
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long' }).format(date)
}

export function shiftYearMonth(yyyyMm: YearMonth, deltaMonths: number): YearMonth {
  const parsed = parseYearMonthAsDate(yyyyMm)
  if (!parsed) return yyyyMm
  parsed.setMonth(parsed.getMonth() + deltaMonths)
  return toYearMonth(parsed)
}

export function parseISODate(date: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  const day = Number(match[3])
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || !Number.isFinite(day)) return null
  const parsed = new Date(year, monthIndex, day)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed
}

export function parseYearMonthAsDate(yyyyMm: string): Date | null {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm)
  if (!match) return null
  const year = Number(match[1])
  const monthIndex = Number(match[2]) - 1
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) return null
  return new Date(year, monthIndex, 1)
}

export function getMonthGrid(yyyyMm: YearMonth, now = new Date()): CalendarCell[] {
  const firstDay = parseYearMonthAsDate(yyyyMm)
  if (!firstDay) return []

  // Monday-first grid.
  const startOfWeek = 1 // 0=Sunday, 1=Monday
  const weekday = firstDay.getDay() // 0..6
  const leading = (weekday - startOfWeek + 7) % 7

  const start = new Date(firstDay)
  start.setDate(start.getDate() - leading)

  const cells: CalendarCell[] = []
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    const date = toLocalISODate(d)
    cells.push({
      date,
      inMonth: toYearMonth(d) === yyyyMm,
      isToday: toLocalISODate(d) === toLocalISODate(now),
    })
  }

  return cells
}

export function weekdayLabels(): string[] {
  return ['一', '二', '三', '四', '五', '六', '日']
}

export function isoDateToLabel(date: ISODate): string {
  const parsed = parseISODate(date)
  if (!parsed) return date
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', weekday: 'short' }).format(parsed)
}
