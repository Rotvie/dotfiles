import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Cat, Pose } from '../types'

// Colors from ~/.claude/themes/minimal-monochrome.json
const SILVER = '#eef2f7'
const BLUE = '#8fb4ff'
const GREY = '#9ba4b2'

const WIDTH = 10
const GROOM_AFTER_MS = 45_000
const SLEEP_AFTER_MS = 60_000
const LONG_TURN_MS = 30_000

// How often the cat changes, by what it is doing. Asleep or collapsed it barely ticks.
const TICK_MS: Record<Pose, number> = {
  walk: 300,
  react: 400,
  sit: 1500,
  groom: 900,
  sleep: 2000,
}
const COLLAPSED_TICK_MS = 5000

const CAT_WORDS = /\b(cats?|kitty|kitten|gat[oa]s?|gatit[oa]s?|michi|neko)\b|猫|ねこ|ネコ/i

const cat = atom({ plugin: 'terminal-cat', key: 'cat' } as const, {
  x: 0,
  dir: 1,
  pose: 'sit',
  frame: 0,
} as Cat)

// Module variables reset on reload; the cat itself lives in $.state.
let columns = 60
let isWorking = false
let isCollapsed = false
let lastActiveAt = 0
let turnStartedAt = 0
let timer: { cancel: () => void } | undefined

const same = (a: Cat, b: Cat) =>
  a.x === b.x && a.dir === b.dir && a.pose === b.pose && a.frame === b.frame &&
  a.face === b.face && a.note === b.note && a.until === b.until

// The cat's next state from the current one. Pure: no $ here.
function advance(c: Cat, now: number): Cat {
  if (c.pose === 'react' && c.until !== undefined && now < c.until) return c
  const maxX = Math.max(0, columns - WIDTH - 1)
  if (isWorking) {
    let dir = c.dir
    let x = c.x + dir
    if (x >= maxX) { x = maxX; dir = -1 }
    if (x <= 0) { x = 0; dir = 1 }
    return { x, dir, pose: 'walk', frame: c.frame + 1 }
  }
  const idle = now - lastActiveAt
  const pose: Pose = idle > SLEEP_AFTER_MS ? 'sleep' : idle > GROOM_AFTER_MS ? 'groom' : 'sit'
  return { x: Math.min(c.x, maxX), dir: c.dir, pose, frame: c.frame + 1 }
}

async function step($: EngineInterface) {
  if (isCollapsed) return
  const now = await $.clock.now()
  if (isWorking) lastActiveAt = now
  const c = await read($, cat)
  const n = advance(c, now)
  // Write only when something changed, so nothing redraws for nothing.
  if (!same(c, n)) await update($, cat, () => n)
}

async function loop($: EngineInterface) {
  try {
    await step($)
  } catch {
    // A missed frame is fine; keep the loop alive.
  }
  const c = await read($, cat).catch(() => null)
  const ms = isCollapsed ? COLLAPSED_TICK_MS : TICK_MS[c?.pose ?? 'sit']
  timer = $.clock.after(ms, () => {
    void loop($)
  })
}

// Show a face for a moment, then go back to what the cat was doing.
async function react($: EngineInterface, face: string, note: string, ms: number) {
  try {
    const now = await $.clock.now()
    lastActiveAt = now
    await update($, cat, c => ({ ...c, pose: 'react' as const, face, note, until: now + ms }))
  } catch {
    // A cat that misses a reaction is still a cat.
  }
}

function toolReaction(tool: string): [string, string] | null {
  if (tool === 'Bash') return ['( oωo )', '$_']
  if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') return ['( ^ω^ )ﾉ', 'tap tap']
  if (tool === 'WebSearch' || tool === 'WebFetch') return ['( oωo )', '?']
  if (tool === 'Read' || tool === 'Grep' || tool === 'Glob') return ['( ･ω･ )', 'sniff']
  return null
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    lastActiveAt = await $.clock.now()
    await $.command.register({ name: 'pet', description: 'Pet the cat' })
    timer?.cancel()
    void loop($)
    return next(e)
  })

  on('command.run', { command: 'pet' }, async $ => {
    await react($, '( -ω- )', 'purr ♡', 4000)
    return { text: '( -ω- ) purr ♡' }
  })

  on('prompt.submit', async ($, e, next) => {
    turnStartedAt = await $.clock.now()
    // Only checks for cat words, here and now; the text is not stored or sent anywhere.
    if (CAT_WORDS.test(e.text)) await react($, '( ♡ω♡ )', '♡', 3000)
    else await react($, '( OωO )', '!', 1200)
    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    const r = toolReaction(e.tool)
    if (r) await react($, r[0], r[1], 1800)
    const result = await next(e)
    if ('isError' in result && result.isError) await react($, '( OдO )', '!!', 2500)
    return result
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const took = (await $.clock.now()) - turnStartedAt
    if (e.reason === 'error') await react($, '( OдO )', '!!', 2500)
    else if (e.reason === 'answer' && turnStartedAt > 0 && took > LONG_TURN_MS) {
      await react($, '( ^ω^ )', '✓ done', 3500)
    }
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    columns = e.props.bodyColumns
    isWorking = e.props.isWorking
    isCollapsed = e.props.isCollapsed

    const c = await read($, cat)
    const { Box, Text } = $.ui.resolve(e)
    const indent = ' '.repeat(Math.max(0, c.x))
    const pad = (s: string) => s.padEnd(WIDTH, ' ')
    const tail = c.frame % 2 === 0 ? '~' : '_'

    let ears = ' /\\_/\\'
    let face = '( ･ω･ )'
    let note = ''
    if (c.pose === 'walk') {
      // The tail trails behind; the eyes look where it is going.
      if (c.dir === 1) { ears = '  /\\_/\\'; face = `${tail}( ･ω･)` }
      else { face = `(･ω･ )${tail}` }
    } else if (c.pose === 'sit') {
      if (c.frame % 6 === 0) face = '( -ω- )'
      if (c.frame % 9 === 4) ears = ' /\\_/|'
    } else if (c.pose === 'groom') {
      face = c.frame % 2 === 0 ? '( -ω- )ﾉ' : '( -ω- ) '
    } else if (c.pose === 'sleep') {
      face = '( -ω- )'
      note = ['z', 'zZ', 'zZz', ''][c.frame % 4] ?? ''
    } else {
      face = c.face ?? face
      note = c.note ?? ''
    }

    return (
      <Box flexDirection="column">
        <Text color={SILVER}>
          {indent}
          {pad(ears)}
          <Text color={BLUE}>{note}</Text>
        </Text>
        <Text color={c.pose === 'sleep' ? GREY : SILVER}>
          {indent}
          {pad(face)}
        </Text>
      </Box>
    )
  })
}
