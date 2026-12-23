import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createCostProjection,
  isPeakTime,
  resolveHolidays,
  resolvePrices,
  lookupPrice,
} from '../lib/pricing.mjs'

/** Beijing wall-clock to epoch milliseconds. */
const bj = (iso) => Date.parse(`${iso}+08:00`)

const PEAK_TIME = bj('2026-12-23T10:00:00') // Wednesday
const OFF_PEAK_TIME = bj('2026-12-23T20:00:00')

const usage = (input = 0, cacheRead = 0, cacheWrite = 0, output = 0) => ({
  inputTokens: input,
  cacheReadTokens: cacheRead,
  cacheWriteTokens: cacheWrite,
  outputTokens: output,
})

let seq = 0
const nextSeq = () => seq++

const header = (provider, model, time = PEAK_TIME) => ({
  type: 'request/header', seq: nextSeq(), time,
  data: { header: { config: { provider, model } }, reason: 'initial' },
})

const message = (turn, step, provider, model, bucket, time = PEAK_TIME) => ({
  type: 'assistant/message', seq: nextSeq(), time,
  data: {
    turn, step, usage: bucket,
    message: { source: { kind: 'model', provider, model } },
  },
})

const attempt = (turn, step, bucket, time = PEAK_TIME, stream = false) => ({
  type: 'assistant/attempt', seq: nextSeq(), time,
  data: {
    turn, step,
    stream: [{ type: 'chunk', chunk: { type: 'usage', usage: bucket } }],
  },
})

function run(events, inherited = 0, config = {}) {
  const projection = createCostProjection(config)
  let state = projection.init({ id: 'test' }, inherited)
  for (const event of events) state = projection.apply(state, event)
  const view = projection.wire.view(state)
  projection.wire.viewSchema.parse(view)
  projection.stateSchema.parse(state)
  return view
}

const cost = (view, part = 'total') => view[part].cost.total
const flash = { peak: { input: 2, cacheRead: 0.04, cacheWrite: 2, output: 8 }, offPeak: { input: 1, cacheRead: 0.02, cacheWrite: 1, output: 4 } }

test('flash cache hit, miss, cache write, and output prices at peak', () => {
  seq = 0
  const view = run([message(1, 1, 'deepseek-account', 'deepseek-flash', usage(1_000_000, 1_000_000, 1_000_000, 1_000_000))])
  assert.equal(view.currency, 'CNY')
  assert.equal(cost(view), 2 + 0.04 + 2 + 8)
  assert.equal(view.total.peakCost, cost(view))
  assert.equal(view.total.offPeakCost, 0)
})

test('flash prices at off-peak are half', () => {
  seq = 0
  const view = run([message(1, 1, 'deepseek-account', 'deepseek-flash', usage(1_000_000, 1_000_000, 0, 1_000_000), OFF_PEAK_TIME)])
  assert.equal(cost(view), 1 + 0.02 + 4)
  assert.equal(view.total.offPeakCost, cost(view))
})

test('pro prices and peak detection', () => {
  seq = 0
  const peak = run([message(1, 1, 'deepseek-account', 'deepseek-v4-pro', usage(1_000_000, 1_000_000, 0, 1_000_000), PEAK_TIME)])
  assert.equal(cost(peak), 9 + 0.3 + 27)
  seq = 0
  const off = run([message(1, 1, 'deepseek-account', 'deepseek-v4-pro', usage(1_000_000, 1_000_000, 0, 1_000_000), OFF_PEAK_TIME)])
  assert.equal(cost(off), 4.5 + 0.15 + 13.5)
})

test('retired flash names bill at flash prices', () => {
  seq = 0
  const view = run([message(1, 1, 'deepseek-account', 'deepseek-v4-flash', usage(1_000_000, 0, 0, 1_000_000))])
  assert.equal(cost(view), 2 + 8)
  assert.equal(view.total.models[0].priced, true)
})

test('a later settlement for the same step replaces the earlier attempt', () => {
  seq = 0
  const view = run([
    attempt(1, 1, usage(800, 200, 0, 0)),
    message(1, 1, 'deepseek-account', 'deepseek-flash', usage(1_000, 500, 0, 300)),
  ])
  assert.equal(view.total.tokens.input, 1_000)
  assert.equal(view.total.tokens.cacheRead, 500)
  assert.equal(view.total.tokens.output, 300)
  assert.equal(cost(view), (1_000 * 2 + 500 * 0.04 + 300 * 8) / 1e6)
})

test('identical streamed usage does not double count', () => {
  seq = 0
  const same = usage(500, 100, 0, 50)
  const view = run([
    attempt(1, 1, same, PEAK_TIME, true),
    message(1, 1, 'deepseek-account', 'deepseek-flash', same),
  ])
  assert.equal(view.total.tokens.input, 500)
  assert.equal(view.total.tokens.total, 650)
})

test('retry-started opens a new slot so a retried attempt adds', () => {
  seq = 0
  const view = run([
    attempt(1, 1, usage(400, 0, 0, 100)),
    { type: 'llm/retry-started', seq: nextSeq(), time: PEAK_TIME, data: { turn: 1, step: 1 } },
    message(1, 1, 'deepseek-account', 'deepseek-flash', usage(900, 0, 0, 200)),
  ])
  assert.equal(view.total.tokens.input, 1_300)
  assert.equal(view.total.tokens.output, 300)
})

test('a usage chunk is read from a streamed attempt and priced by the current header', () => {
  seq = 0
  const view = run([
    header('deepseek-account', 'deepseek-v4-pro'),
    { type: 'assistant/attempt', seq: nextSeq(), time: PEAK_TIME, data: {
      turn: 1, step: 1,
      stream: [{ type: 'chunk', chunk: { type: 'usage', usage: usage(1_000_000, 0, 0, 0) } }],
    } },
  ])
  assert.equal(cost(view), 9)
})

test('each request uses its own route price', () => {
  seq = 0
  const view = run([
    header('deepseek-account', 'deepseek-flash'),
    attempt(1, 1, usage(1_000_000, 0, 0, 0)),
    header('deepseek-account', 'deepseek-v4-pro'),
    attempt(2, 1, usage(1_000_000, 0, 0, 0)),
  ])
  assert.equal(cost(view), 2 + 9)
  assert.equal(view.total.models.length, 2)
})

test('inherited fork history is in total but excluded from own', () => {
  seq = 0
  const view = run([
    message(1, 1, 'deepseek-account', 'deepseek-flash', usage(1_000_000, 0, 0, 0)),
    { type: 'session/end-seed', seq: nextSeq(), time: PEAK_TIME, data: { inherited: true } },
    message(2, 1, 'deepseek-account', 'deepseek-flash', usage(0, 0, 0, 1_000_000)),
  ], 2)
  assert.equal(cost(view, 'total'), 2 + 8)
  assert.equal(cost(view, 'own'), 8)
  assert.equal(view.own.tokens.input, 0)
})

test('an unlisted model is reported as unpriced with its tokens', () => {
  seq = 0
  const view = run([message(1, 1, 'other', 'mystery-model', usage(123, 45, 0, 67))])
  assert.equal(cost(view), 0)
  assert.equal(view.total.tokens.total, 235)
  assert.equal(view.total.unpricedTokens, 235)
  assert.deepEqual(view.total.unpricedModels, ['other/mystery-model'])
  assert.equal(view.total.models[0].priced, false)
})

test('price overrides and custom models are configurable', () => {
  const table = resolvePrices({ prices: {
    'deepseek-flash': { peak: { input: 10, output: 20 } },
    'mystery-model': { offPeak: { input: 1, output: 2 } },
  } })
  assert.deepEqual(lookupPrice(table, 'deepseek-flash').peak, { input: 10, cacheRead: 0.04, cacheWrite: 2, output: 20 })
  assert.deepEqual(lookupPrice(table, 'mystery-model').peak, { input: 2, cacheRead: 2, cacheWrite: 2, output: 4 })
  assert.equal(lookupPrice(table, 'deepseek-v4-flash'), table.get('deepseek-flash'))
  assert.equal(lookupPrice(table, 'unknown'), undefined)
})

test('weekend and Chinese public holidays are off-peak', () => {
  const holidays = resolveHolidays({ holidays: ['2027-01-01'] })
  assert.equal(isPeakTime(bj('2026-12-23T10:00:00'), holidays), true) // Wednesday
  assert.equal(isPeakTime(bj('2026-12-23T20:00:00'), holidays), false)
  assert.equal(isPeakTime(bj('2026-12-26T10:00:00'), holidays), false) // Saturday
  assert.equal(isPeakTime(bj('2026-10-01T10:00:00'), holidays), false) // National Day
  assert.equal(isPeakTime(bj('2027-01-01T10:00:00'), holidays), false) // user-added holiday
  assert.equal(isPeakTime(bj('2026-12-24T13:00:00'), holidays), false) // lunch break
  assert.equal(isPeakTime(bj('2026-12-24T17:59:00'), holidays), true)
  assert.equal(isPeakTime(bj('2026-12-24T18:00:00'), holidays), false)
})

test('state validation rejects malformed persisted state', () => {
  const projection = createCostProjection()
  assert.throws(() => projection.stateSchema.parse({}), /conversationCost state invalid/)
  assert.throws(() => projection.stateSchema.parse({
    inherited: 0, route: null, lastAll: null, lastOwn: null,
    all: { routes: {} }, own: { routes: { x: { provider: 'p', model: 'm', peak: { input: 1 }, offPeak: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 } } } },
  }), /conversationCost state invalid/)
})

test('the effective view is stable in shape for an empty session', () => {
  const projection = createCostProjection()
  const state = projection.init({ id: 'empty' }, 0)
  const view = projection.wire.view(state)
  assert.equal(cost(view), 0)
  assert.equal(view.total.tokens.total, 0)
  assert.deepEqual(view.own.models, [])
})
