import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createCostProjection,
  isPeakTime,
  resolveHolidays,
  resolvePrices,
  lookupPrice,
  STATE_VERSION,
} from '../lib/pricing.mjs'
import { USD_TO_CNY } from '../lib/catalog.mjs'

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
const close = (actual, expected) => assert.ok(
  Math.abs(actual - expected) < 1e-9,
  `expected ${expected}, got ${actual}`,
)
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
  assert.deepEqual(lookupPrice(table, 'deepseek-flash').peak[0], { upTo: Infinity, input: 10, cacheRead: 0.04, cacheWrite: 2, output: 20 })
  assert.deepEqual(lookupPrice(table, 'mystery-model').peak[0], { upTo: Infinity, input: 2, cacheRead: 2, cacheWrite: 2, output: 4 })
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
  assert.equal(STATE_VERSION, 2)
})

test('the effective view is stable in shape for an empty session', () => {
  const projection = createCostProjection()
  const state = projection.init({ id: 'empty' }, 0)
  const view = projection.wire.view(state)
  assert.equal(cost(view), 0)
  assert.equal(view.total.tokens.total, 0)
  assert.deepEqual(view.own.models, [])
})

test('the same model id is priced per provider route', () => {
  const table = resolvePrices()
  const official = lookupPrice(table, 'deepseek-v4-pro', 'deepseek-account')
  const bailian = lookupPrice(table, 'deepseek-v4-pro', 'bailian')
  assert.equal(official.peak[0].input, 9)
  assert.equal(official.peak[0].cacheRead, 0.3)
  assert.equal(official.offPeak[0].output, 13.5)
  assert.equal(bailian.peak[0].input, 12)
  assert.equal(bailian.peak[0].cacheRead, 1)
  assert.equal(bailian.peak[0].output, 24)

  seq = 0
  const pro = run([message(1, 1, 'deepseek-account', 'deepseek-v4-pro', usage(1_000_000, 1_000_000, 0, 1_000_000))])
  close(cost(pro), 9 + 0.3 + 27)
  seq = 0
  const resold = run([message(1, 1, 'bailian', 'deepseek-v4-pro', usage(1_000_000, 1_000_000, 0, 1_000_000))])
  close(cost(resold), 12 + 1 + 24)
})

test('qwen context-length tiers follow the prompt size and include cached input', () => {
  seq = 0
  let view = run([message(1, 1, 'bailian', 'qwen3.7-flash', usage(32_000, 0, 0, 0))])
  close(cost(view), 32_000 * 0.2 / 1e6)
  seq = 0
  view = run([message(1, 1, 'bailian', 'qwen3.7-flash', usage(32_001, 0, 0, 0))])
  close(cost(view), 32_001 * 0.6 / 1e6)
  seq = 0
  view = run([message(1, 1, 'bailian', 'qwen3.7-flash', usage(256_000, 0, 0, 1_000_000))])
  close(cost(view), (256_000 * 0.6 + 1_000_000 * 2.4) / 1e6)
  seq = 0
  view = run([message(1, 1, 'bailian', 'qwen3.7-flash', usage(256_001, 0, 0, 1_000_000))])
  close(cost(view), (256_001 * 1.2 + 1_000_000 * 4.8) / 1e6)
  seq = 0
  view = run([message(1, 1, 'bailian', 'qwen3.7-flash', usage(1, 32_000, 0, 0))])
  close(cost(view), (1 * 0.6 + 32_000 * 0.12) / 1e6)
})

test('provider books, prefixed ids and dated snapshots resolve as expected', () => {
  const table = resolvePrices()
  assert.deepEqual(
    lookupPrice(table, 'deepseek-v4.1-flash-1214', 'bailian').peak[0],
    { upTo: Infinity, input: 2, cacheRead: 0.04, cacheWrite: 2, output: 8 },
  )
  assert.deepEqual(
    lookupPrice(table, 'deepseek-v4-pro-0813', 'bailian').peak[0],
    { upTo: Infinity, input: 9, cacheRead: 0.9, cacheWrite: 9, output: 27 },
  )
  assert.deepEqual(
    lookupPrice(table, 'deepseek-v4-pro-0813', 'bailian').offPeak[0],
    { upTo: Infinity, input: 4.5, cacheRead: 0.45, cacheWrite: 4.5, output: 13.5 },
  )
  assert.equal(lookupPrice(table, 'ZHIPU/GLM-5.4', 'bailian').peak[0].input, 8)
  assert.equal(lookupPrice(table, 'ZHIPU/GLM-5.4', 'bailian').peak[0].cacheRead, 2)
  assert.equal(lookupPrice(table, 'ZHIPU/GLM-5.3-Flash', 'bailian').peak[0].cacheRead, 0.23)
  assert.equal(lookupPrice(table, 'kimi/kimi-k2.6', 'bailian').peak[0].cacheRead, 1.1)
  assert.equal(lookupPrice(table, 'kimi-k2.6', 'bailian').peak[0].cacheRead, 1.3)
  assert.equal(lookupPrice(table, 'kimi/kimi-k2.8-preview', 'bailian').peak[0].cacheRead, 1.7)
  assert.equal(lookupPrice(table, 'MiniMax/MiniMax-M4', 'bailian').peak[0].cacheRead, 0.3)
  assert.equal(lookupPrice(table, 'MiniMax-M2.5', 'bailian').peak[0].cacheRead, 0.42)
  assert.equal(lookupPrice(table, 'MiniMax/MiniMax-M2.5', 'bailian').peak[0].cacheRead, 0.21)
  assert.equal(lookupPrice(table, 'stepfun/step-5-preview', 'bailian').peak[0].cacheRead, 0.35)
  assert.equal(lookupPrice(table, 'cmaas-qwen3.8-flash', 'bailian').peak[0].input, 3.2)
  assert.equal(lookupPrice(table, 'cmaas-qwen3.8-flash', 'bailian').peak[0].cacheRead, 0.4)
  assert.equal(lookupPrice(table, 'cmaas-glm-5.3', 'bailian').peak[0].input, 16)
  assert.equal(lookupPrice(table, 'qwen3-coder-flash-2025-07-28', 'bailian').peak[0].input, 1)
  assert.equal(lookupPrice(table, 'vanchin/deepseek-v4-pro', 'bailian').peak[0].cacheRead, 1)
  assert.equal(lookupPrice(table, 'siliconflow/deepseek-v3.2', 'bailian').peak[0].input, 2)
})

test('flat-priced models cost the same at peak and off-peak times without a time split', () => {
  seq = 0
  const peak = run([message(1, 1, 'bailian', 'kimi-k3.1-pro', usage(1_000_000, 1_000_000, 0, 1_000_000), PEAK_TIME)])
  seq = 0
  const off = run([message(1, 1, 'bailian', 'kimi-k3.1-pro', usage(1_000_000, 1_000_000, 0, 1_000_000), OFF_PEAK_TIME)])
  close(cost(peak), 13 + 1.3 + 68)
  close(cost(off), 13 + 1.3 + 68)
  assert.equal(peak.total.peakCost, 0)
  assert.equal(peak.total.offPeakCost, 0)
  assert.equal(off.total.peakCost, 0)
  assert.equal(off.total.offPeakCost, 0)
})

test('ernie uses its own 08:00-22:00 Beijing peak window', () => {
  seq = 0
  const day = run([message(1, 1, 'baidu', 'ERNIE-5.5-Flash', usage(1_000_000, 0, 0, 1_000_000), bj('2026-12-23T10:00:00'))])
  close(cost(day), 2 + 4)
  seq = 0
  const night = run([message(1, 1, 'baidu', 'ERNIE-5.5-Flash', usage(1_000_000, 0, 0, 1_000_000), bj('2026-12-23T23:00:00'))])
  close(cost(night), 1 + 2)
  seq = 0
  const boundary = run([message(1, 1, 'baidu', 'ERNIE-5.5-Flash', usage(1_000_000, 0, 0, 1_000_000), bj('2026-12-23T22:00:00'))])
  close(cost(boundary), 1 + 2)
})

test('siliconflow uses its own 02:00-08:00 off-peak window', () => {
  seq = 0
  const evening = run([message(1, 1, 'siliconflow', 'deepseek-ai/DeepSeek-V4.1-Flash', usage(1_000_000, 0, 0, 1_000_000), bj('2026-12-23T20:00:00'))])
  close(cost(evening), 2 + 8)
  seq = 0
  const night = run([message(1, 1, 'siliconflow', 'deepseek-ai/DeepSeek-V4.1-Flash', usage(1_000_000, 0, 0, 1_000_000), bj('2026-12-23T03:00:00'))])
  close(cost(night), 1 + 4)
  seq = 0
  const morning = run([message(1, 1, 'siliconflow', 'deepseek-ai/DeepSeek-V4.1-Flash', usage(1_000_000, 0, 0, 1_000_000), bj('2026-12-23T08:00:00'))])
  close(cost(morning), 2 + 8)
})

test('usd prices convert to cny with a configurable rate', () => {
  const table = resolvePrices({
    usdToCny: 8,
    prices: { 'usd-model': { currency: 'USD', input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 2 } },
  })
  assert.deepEqual(lookupPrice(table, 'usd-model').peak[0], {
    upTo: Infinity, input: 8, cacheRead: 0.8, cacheWrite: 10, output: 16,
  })
  seq = 0
  const view = run(
    [message(1, 1, 'other', 'usd-model', usage(1_000_000, 1_000_000, 1_000_000, 1_000_000))],
    0,
    { usdToCny: 8, prices: { 'usd-model': { currency: 'USD', input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 2 } } },
  )
  close(cost(view), 8 + 0.8 + 10 + 16)
  const fallback = resolvePrices({ usdToCny: -1, prices: { 'usd-2': { currency: 'USD', input: 1, output: 2 } } })
  close(lookupPrice(fallback, 'usd-2').peak[0].input, 7.1)
})

test('providerPrices overrides apply to that provider only', () => {
  const table = resolvePrices({ providerPrices: {
    bailian: { 'glm-5.4': { output: 99 } },
  } })
  assert.equal(lookupPrice(table, 'ZHIPU/GLM-5.4', 'bailian').peak[0].output, 99)
  assert.equal(lookupPrice(table, 'ZHIPU/GLM-5.4', 'bailian').peak[0].input, 8)
  assert.equal(lookupPrice(table, 'GLM-5.4', 'zhipu').peak[0].output, 28)
})

test('flat overrides preserve built-in context bands', () => {
  const table = resolvePrices({ prices: { 'qwen3.7-flash': { output: 100 } } })
  const price = lookupPrice(table, 'qwen3.7-flash', 'bailian')
  assert.equal(price.peak[0].output, 100)
  assert.equal(price.peak[1].output, 100)
  assert.equal(price.peak[0].input, 0.2)
  assert.equal(price.peak[1].input, 0.6)
  assert.equal(price.peak[2].upTo, Infinity)
})

test('qwen cache-hit exceptions use their published prices', () => {
  const table = resolvePrices()
  assert.equal(lookupPrice(table, 'qwen3.8-max', 'bailian').peak[0].cacheRead, 1.5)
  assert.equal(lookupPrice(table, 'qwen3.8-max-0902', 'bailian').peak[0].cacheRead, 1.5)
  assert.equal(lookupPrice(table, 'qwen3.8-2.4t-a95b', 'bailian').peak[0].cacheRead, 1.5)
  assert.equal(lookupPrice(table, 'qwen3.8-flash', 'bailian').peak[0].cacheRead, 0.1)
  assert.equal(lookupPrice(table, 'qwen4-35b-a3b', 'bailian').peak[0].cacheRead, 0.02)
  assert.equal(lookupPrice(table, 'qwen-plus-character', 'bailian').peak[0].cacheRead, 0.16)
  assert.equal(lookupPrice(table, 'qwen-plus-character', 'bailian').peak[0].cacheWrite, 1)
  assert.equal(lookupPrice(table, 'qwen3.7-max-preview', 'bailian').peak[0].cacheRead, 12)
})

test('openai short and long context tiers switch above 272k prompt tokens', () => {
  const rate = USD_TO_CNY
  seq = 0
  const short = run([message(1, 1, 'openai', 'gpt-5.4', usage(272_000, 0, 0, 1_000_000))])
  close(cost(short), (272_000 * 2.5 + 1_000_000 * 15) / 1e6 * rate)
  seq = 0
  const long = run([message(1, 1, 'openai', 'gpt-5.4', usage(272_001, 0, 0, 1_000_000))])
  close(cost(long), (272_001 * 5 + 1_000_000 * 22.5) / 1e6 * rate)
})

test('openai cached input and prompt cache write prices are included', () => {
  seq = 0
  const view = run([message(1, 1, 'openai', 'gpt-6.3-astra', usage(100_000, 50_000, 50_000, 1_000_000))])
  close(cost(view), (100_000 * 8 + 50_000 * 0.4 + 50_000 * 10 + 1_000_000 * 40) / 1e6 * USD_TO_CNY)
  const table = resolvePrices()
  close(lookupPrice(table, 'gpt-5.6').peak[0].input, 5 * USD_TO_CNY)
  close(lookupPrice(table, 'gpt-5.4-2026-03-05').peak[0].input, 2.5 * USD_TO_CNY)
  close(lookupPrice(table, 'gpt-5.4-mini').peak[0].output, 4.5 * USD_TO_CNY)
})

test('anthropic cache writes and haiku prompt-length tiers are priced', () => {
  const rate = USD_TO_CNY
  seq = 0
  const opus = run([message(1, 1, 'anthropic', 'claude-opus-5-6', usage(1_000_000, 1_000_000, 1_000_000, 1_000_000))])
  close(cost(opus), (4 + 0.2 + 5 + 20) * rate)
  seq = 0
  const haikuShort = run([message(1, 1, 'anthropic', 'claude-haiku-5-5', usage(100_000, 0, 0, 1_000_000))])
  close(cost(haikuShort), (100_000 * 0.1 + 1_000_000 * 0.5) / 1e6 * rate)
  seq = 0
  const haikuLong = run([message(1, 1, 'anthropic', 'claude-haiku-5-5', usage(100_001, 0, 0, 1_000_000))])
  close(cost(haikuLong), (100_001 * 0.5 + 1_000_000 * 2.5) / 1e6 * rate)
  const table = resolvePrices()
  close(lookupPrice(table, 'claude-haiku-4-5-20251001').peak[0].output, 5 * rate)
  close(lookupPrice(table, 'claude-sonnet-4-6').peak[0].cacheWrite, 3.75 * rate)
})

test('retired models are never mapped to a current family price', () => {
  const table = resolvePrices()
  assert.equal(lookupPrice(table, 'qwen-max-1201', 'bailian'), undefined)
  assert.equal(lookupPrice(table, 'qwen-max-0107', 'bailian'), undefined)
  assert.equal(lookupPrice(table, 'qwen-turbo-2024-11-01', 'bailian'), undefined)
  assert.equal(lookupPrice(table, 'qwen2.5-0.5b-instruct', 'bailian'), undefined)
})

test('gemini context tiers and cached input prices are applied', () => {
  const rate = USD_TO_CNY
  seq = 0
  const short = run([message(1, 1, 'google', 'gemini-3.1-pro-preview', usage(200_000, 0, 0, 1_000_000))])
  close(cost(short), (200_000 * 2 + 1_000_000 * 12) / 1e6 * rate)
  seq = 0
  const long = run([message(1, 1, 'google', 'gemini-3.1-pro-preview', usage(200_001, 0, 0, 1_000_000))])
  close(cost(long), (200_001 * 4 + 1_000_000 * 18) / 1e6 * rate)
  seq = 0
  const carbon = run([message(1, 1, 'google', 'gemini-4-carbon', usage(1_000_000, 1_000_000, 0, 1_000_000))])
  close(cost(carbon), (4 + 0.2 + 20) * rate)
  const table = resolvePrices()
  close(lookupPrice(table, 'gemini-4-carbon').peak[0].cacheWrite, 0)
  close(lookupPrice(table, 'gemini-3.8-flash').peak[0].input, 1.5 * rate)
  close(lookupPrice(table, 'gemini-4-argon', 'google').peak[0].input, 4 * rate)
})

test('xai grok tiers and mistral prices are applied', () => {
  const rate = USD_TO_CNY
  seq = 0
  const short = run([message(1, 1, 'xai', 'grok-4.7', usage(199_999, 0, 0, 1_000_000))])
  close(cost(short), (199_999 * 2 + 1_000_000 * 6) / 1e6 * rate)
  seq = 0
  const long = run([message(1, 1, 'xai', 'grok-4.7-latest', usage(200_000, 0, 0, 1_000_000))])
  close(cost(long), (200_000 * 4 + 1_000_000 * 12) / 1e6 * rate)
  const table = resolvePrices()
  close(lookupPrice(table, 'grok-4.20', 'xai').peak[0].cacheRead, 0.2 * rate)
  close(lookupPrice(table, 'grok-4.7', 'xai').peak[0].cacheWrite, 0)
  close(lookupPrice(table, 'mistral-large-latest', 'mistral').peak[0].input, 0.7 * rate)
  close(lookupPrice(table, 'mistral-large-latest', 'mistral').peak[0].cacheRead, 0.07 * rate)
  close(lookupPrice(table, 'mistral-medium-3-5-26-04', 'mistral').peak[0].output, 7.5 * rate)
  close(lookupPrice(table, 'codestral-latest', 'mistral').peak[0].cacheWrite, 0)
})

test('all built-in price books resolve without warnings', () => {
  const warnings = []
  const original = console.warn
  console.warn = (...args) => warnings.push(args.join(' '))
  try {
    resolvePrices()
  } finally {
    console.warn = original
  }
  assert.deepEqual(warnings, [])
})
