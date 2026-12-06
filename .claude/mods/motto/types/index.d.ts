export type HabitMark = {
  name: string
  isWeekly: boolean
  done: number
  target: number
}

export type Gap = {
  planned: number
  done: number
  overdue: number
  oldestOverdueDays: number
  next: string | null
  isNextLate?: boolean
  habits?: HabitMark[]
  readAt: number
}

declare module 'claude-code' {
  interface PluginState {
    motto: { gap: Gap | null; error: string | null }
  }
}
