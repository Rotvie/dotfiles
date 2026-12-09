import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'terminal-cat',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 10,
    bodyColumns: 60,
    scroll: { offset: 0, bodyRows: 9 },
    view: {},
  },
} as const

test('the cat sits above the prompt when idle', async $ => {
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.find({ type: 'Text', text: /\( [･-]ω[･-] \)/ })).toBeTruthy()
    await ui.unmount()
  }
})

test('the cat yields to a survey', async $ => {
  const ui = await $.ui.mount({
    ...BAND,
    props: { ...BAND.props, hasSurvey: true },
    surface: 'terminal',
  })
  expect(await ui.find({ type: 'Text', text: /ω/ })).toBeFalsy()
  await ui.unmount()
})

test('a failed tool call startles the cat', async ($, on) => {
  mock.clock(on)
  on('tool.call', () => ({ result: {}, isError: true, text: 'boom' }))
  await $.tool.call({ tool: 'Bash', command: 'false' })
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })
  expect(await ui.find({ type: 'Text', text: /OдO/ })).toBeTruthy()
  await ui.unmount()
})
