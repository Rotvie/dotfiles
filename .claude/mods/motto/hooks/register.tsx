import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Gap, HabitMark } from '../types'

// One line shows at a time, changing every hour, so each message comes back several times a day.
// Lines after the first: Leevi, "Why New York Rewires Ambitious People Into Winners" (youtu.be/CbJpe5vIRIY).
const MOTTOS = [
  'The best predictor of success is the distance between planning and execution.',
  'Act before you are ready. No one gives you permission: take it.',
  'Set the goal that scares you. Sure you can hit it means it is too small.',
  'Your environment sets your standard. Get close to people who play big.',
  'Find people a few steps ahead. Learn the one thing they know that you do not.',
  'Believe your work matters. It raises the ceiling you set for yourself.',
  'Build the capacity to get the outcome, not the outcome. That is what makes risk bearable.',
  'Go niche, charge what you are worth, do not settle.',
  'Clarity comes through action. Start.',
  'Audacity is not inborn. It is built, one bold act at a time.',
]
const MOTTO_MS = 3600_000
const mottoAt = (ms: number) => MOTTOS[Math.floor(ms / MOTTO_MS) % MOTTOS.length]!
const SERVER = 'claude.ai TickTick'
const TZ = 'America/Lima'
const OFFSET_MS = -5 * 3600_000 // Lima has no DST
const REFRESH_MS = 5 * 60_000
const RETRY_MS = 20_000
const MAX_RETRIES = 6
const DAY_MS = 86_400_000

const gap = atom({ plugin: 'motto', key: 'gap' } as const, null)
const error = atom({ plugin: 'motto', key: 'error' } as const, null)

type Task = {
  title?: string | null
  dueDate?: string | null
  startDate?: string | null
  isAllDay?: boolean | null
}

const toMs = (iso: string) => Date.parse(iso.replace(/([+-]\d\d)(\d\d)$/, '$1:$2'))
const localDay = (ms: number) => new Date(ms + OFFSET_MS).toISOString().slice(0, 10)
const localTime = (ms: number) => new Date(ms + OFFSET_MS).toISOString().slice(11, 16)

type Habit = { id?: string | null; name?: string | null; status?: number | null; repeatRule?: string | null }
type HabitDoc = { habitId?: string | null; checkins?: { stamp?: number | null; status?: number | null }[] | null }

type McpResult = { structuredContent?: unknown; content: { type: string; text?: string }[]; isError: boolean }

const resultOf = <T,>(res: McpResult, what: string): T[] => {
  if (res.isError) throw new Error(`${what} failed`)
  const structured = res.structuredContent as { result?: T[] } | undefined
  if (structured?.result) return structured.result
  const text = res.content.find(b => b.type === 'text')?.text ?? '{"result":[]}'
  return (JSON.parse(text) as { result?: T[] }).result ?? []
}

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const stampOf = (ms: number) => Number(localDay(ms).replaceAll('-', ''))

// Day habits due today and weekly quotas (TT_TIMES), Monday-start week.
const habitMarks = (habits: Habit[], docs: HabitDoc[], now: number): HabitMark[] => {
  const dow = new Date(now + OFFSET_MS).getUTCDay()
  const today = stampOf(now)
  const monday = stampOf(now - ((dow + 6) % 7) * DAY_MS)
  const marks: HabitMark[] = []
  for (const h of habits) {
    if (h.status !== 0 || !h.id || !h.name) continue
    const rule = h.repeatRule ?? ''
    const done = (docs.find(d => d.habitId === h.id)?.checkins ?? []).filter(c => c.status === 2)
    const times = /TT_TIMES=(\d+)/.exec(rule)?.[1]
    if (times) {
      const count = done.filter(c => (c.stamp ?? 0) >= monday && (c.stamp ?? 0) <= today).length
      marks.push({ name: h.name, isWeekly: true, done: count, target: Number(times) })
      continue
    }
    const byDay = /BYDAY=([A-Z,]+)/.exec(rule)?.[1]
    const isDue = rule.includes('FREQ=DAILY') || (byDay?.split(',').includes(DAYS[dow]!) ?? false)
    if (!isDue) continue
    marks.push({ name: h.name, isWeekly: false, done: done.some(c => c.stamp === today) ? 1 : 0, target: 1 })
  }
  return marks.sort((a, b) => Number(a.isWeekly) - Number(b.isWeekly))
}

// Every TickTick tool but the read-only ones: a call may change what the band shows.
const TICKTICK_WRITE = /^mcp__claude_ai_TickTick__(?!get_|list_|search|fetch|filter_|query_)/
const AFTER_WRITE_MS = 1_500

// Set by session.start; a reload runs session.start again and resets it.
let refreshSoon: (() => void) | null = null

export const register: Register = on => {
  // A check-in or task change made in this session redraws the band at once, not at the next poll.
  on('tool.call', { tool: TICKTICK_WRITE }, async ($, e, next) => {
    const result = await next(e)
    refreshSoon?.()
    return result
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    let retries = 0
    let latest = 0
    const refresh = async (): Promise<void> => {
      // A poll and a post-write read can overlap; only the newest one may write.
      const run = ++latest
      try {
        const link = await $.mcp.connect(SERVER)
        if (!link.isConnected) {
          // claude.ai connectors join the session a while after it starts: wait, not fail.
          if (link.reason === 'unlisted') {
            $.clock.after(RETRY_MS, () => void refresh())
            return
          }
          throw new Error(`connect: ${link.reason}`)
        }
        const now = await $.clock.now()
        const today = localDay(now)
        const from = localDay(now - 13 * DAY_MS)
        const dow = new Date(now + OFFSET_MS).getUTCDay()
        const habitsRes = await $.mcp.call(link.server, 'list_habits', {})
        const habits = resultOf<Habit>(habitsRes, 'list_habits')
        const habitIds = habits.filter(h => h.status === 0 && h.id).map(h => h.id!)
        const [undoneRes, doneRes, checkinsRes] = await Promise.all([
          $.mcp.call(link.server, 'list_undone_tasks_by_date', {
            search: { startDate: `${from}T00:00:00`, endDate: `${today}T23:59:59` },
            client_timezone: TZ,
          }),
          $.mcp.call(link.server, 'list_completed_tasks_by_date', {
            search: { startDate: `${today}T00:00:00`, endDate: `${today}T23:59:59` },
            client_timezone: TZ,
          }),
          // With no active habit, skip the call: an empty id list must not fail the whole band.
          habitIds.length === 0
            ? Promise.resolve<McpResult>({ content: [], isError: false })
            : $.mcp.call(link.server, 'get_habit_checkins', {
                habit_ids: habitIds,
                from_stamp: stampOf(now - ((dow + 6) % 7) * DAY_MS),
                // to_stamp is exclusive: ask through tomorrow so today's check-ins count.
                to_stamp: stampOf(now + DAY_MS),
                client_timezone: TZ,
              }),
        ])
        const undone = resultOf<Task>(undoneRes, 'undone tasks').filter(t => t.dueDate)
        const done = resultOf<Task>(doneRes, 'completed tasks')
        const docs = resultOf<HabitDoc>(checkinsRes, 'habit check-ins')

        const dueToday = undone.filter(t => localDay(toMs(t.dueDate!)) === today)
        const overdue = undone.filter(t => localDay(toMs(t.dueDate!)) < today)
        const oldest = overdue.reduce((min, t) => Math.min(min, toMs(t.dueDate!)), now)

        // Next is the earliest timed task still ahead, then an all-day one; a timed task whose hour
        // has passed shows only when nothing else is left, marked late.
        const byTime = dueToday
          .map(t => ({ t, at: toMs(t.startDate ?? t.dueDate!) }))
          .sort((a, b) => a.at - b.at)
        const upcoming =
          byTime.find(u => !u.t.isAllDay && u.at >= now) ?? byTime.find(u => u.t.isAllDay) ?? byTime[0]
        const isNextLate = upcoming !== undefined && !upcoming.t.isAllDay && upcoming.at < now
        const nextLabel = upcoming
          ? upcoming.t.isAllDay
            ? `${upcoming.t.title}`
            : `${upcoming.t.title} ${localTime(upcoming.at)}`
          : null

        const snapshot: Gap = {
          planned: dueToday.length + done.length,
          done: done.length,
          overdue: overdue.length,
          oldestOverdueDays: overdue.length ? Math.floor((now - oldest) / DAY_MS) : 0,
          next: nextLabel,
          isNextLate,
          habits: habitMarks(habits, docs, now),
          readAt: now,
        }
        if (run !== latest) return
        await update($, gap, () => snapshot)
        await update($, error, () => null)
        retries = 0
      } catch (err) {
        if (run !== latest) return
        const message = err instanceof Error ? err.message : String(err)
        await update($, error, () => message.slice(0, 80))
        if (retries < MAX_RETRIES) {
          retries += 1
          $.clock.after(RETRY_MS, () => void refresh())
        }
      }
    }

    refreshSoon = () => $.clock.after(AFTER_WRITE_MS, () => void refresh())
    void refresh()
    $.clock.every(REFRESH_MS, () => void refresh())
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const { Box, Text } = $.ui.resolve(e)
    const g = await read($, gap)
    const failed = await read($, error)

    const status = (() => {
      if (!g) {
        return <Text dimColor>{failed ? `TickTick not read: ${failed}` : 'waiting for TickTick…'}</Text>
      }
      if (g.planned === 0) {
        return (
          <Text>
            <Text color="warning">nothing planned today</Text>
            <Text dimColor> · plan before you start</Text>
          </Text>
        )
      }
      const isClosed = g.done === g.planned
      return (
        <Text>
          <Text dimColor>tasks </Text>
          <Text color={isClosed ? 'success' : 'warning'} bold>
            {g.done}/{g.planned}
          </Text>
          {g.overdue > 0 ? (
            <Text color="error">
              {' · '}
              {g.overdue} overdue ({g.oldestOverdueDays}d)
            </Text>
          ) : null}
          {g.next ? (
            g.isNextLate ? (
              <Text>
                <Text dimColor> · </Text>
                <Text color="warning">late {g.next}</Text>
              </Text>
            ) : (
              <Text dimColor> · next {g.next}</Text>
            )
          ) : null}
          {failed ? <Text dimColor> · stale</Text> : null}
        </Text>
      )
    })()

    const marks = g?.habits ?? []
    const habitRow =
      marks.length === 0 ? null : (
        <Text>
          <Text color="claude">▍ </Text>
          {marks.map((m, i) => {
            const isMet = m.done >= m.target
            return (
              <Text key={m.name}>
                {i > 0 ? '  ' : ''}
                <Text color={isMet ? 'success' : m.isWeekly ? 'warning' : 'subtle'}>{isMet ? '●' : m.done > 0 ? '◐' : '○'}</Text>
                <Text> {m.name}</Text>
                {m.isWeekly ? (
                  <Text dimColor>
                    {' '}
                    {m.done}/{m.target}
                  </Text>
                ) : null}
              </Text>
            )
          })}
        </Text>
      )

    // The motto fades once the day's plan is executed: tasks closed, daily habits met.
    const isDayClosed =
      g !== null && g.planned > 0 && g.done === g.planned && marks.every(m => m.isWeekly || m.done >= m.target)

    return (
      <Box flexDirection="column">
        <Text>
          <Text color="claude">▍ </Text>
          <Text italic dimColor={isDayClosed}>
            {mottoAt(await $.clock.now())}
          </Text>
        </Text>
        <Text>
          <Text color="claude">▍ </Text>
          {status}
        </Text>
        {habitRow}
      </Box>
    )
  })
}
