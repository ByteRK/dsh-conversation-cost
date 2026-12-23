/**
 * Price-independent token attribution and CNY cost estimation for one Session.
 *
 * The Host projection accumulates provider-reported token buckets per
 * provider/model route and per peak/off-peak tier. The wire view prices those
 * buckets with the current price table, so editing prices never requires
 * rewriting persisted projection state.
 *
 * Prices are CNY per million tokens. DeepSeek's official schedule (since
 * 2026-08-23) bills weekends as off-peak, and (since 2026-09-19) bills Chinese
 * public holidays as off-peak. Events before 2026-08-23 keep the weekday-hours
 * rule for weekends.
 *
 * @module conversation-cost/pricing
 */

export const PROJECTION_KEY = 'conversationCost'
export const STATE_VERSION = 1
export const VIEW_VERSION = 1

const BUCKET_KEYS = ['input', 'cacheRead', 'cacheWrite', 'output']

/** Beijing-time peak windows, in local hours [start, end). */
const PEAK_HOURS = [
  [9, 12],
  [14, 18],
]

/** Seconds; 2026-08-23 00:00 Beijing time. */
const WEEKEND_VALLEY_FROM_SEC = Math.floor(Date.UTC(2026, 7, 22, 16, 0, 0) / 1000)
/** Seconds; 2026-09-19 00:00 Beijing time. */
const HOLIDAY_VALLEY_FROM_SEC = Math.floor(Date.UTC(2026, 8, 18, 16, 0, 0) / 1000)

/**
 * 2026 Chinese public holidays (weekday closures). Weekends are already
 * off-peak, so adjusted workdays need no separate entry. The user's Config may
 * extend this list for later years.
 */
const DEFAULT_HOLIDAYS = [
  '2026-01-01', '2026-01-02', '2026-01-03',
  '2026-02-15', '2026-02-16', '2026-02-17', '2026-02-18', '2026-02-19',
  '2026-02-20', '2026-02-21', '2026-02-22', '2026-02-23',
  '2026-04-04', '2026-04-05', '2026-04-06',
  '2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04', '2026-05-05',
  '2026-06-19', '2026-06-20', '2026-06-21',
  '2026-09-25', '2026-09-26', '2026-09-27',
  '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04',
  '2026-10-05', '2026-10-06', '2026-10-07',
]

/**
 * Official DeepSeek CNY prices per million tokens. DeepSeek routes do not
 * report cache-write tokens; when a route does report them, charge the
 * uncached-input price (documented in the plugin README).
 */
const DEFAULT_PRICES = {
  'deepseek-flash': {
    peak: { input: 2, cacheRead: 0.04, cacheWrite: 2, output: 8 },
    offPeak: { input: 1, cacheRead: 0.02, cacheWrite: 1, output: 4 },
  },
  'deepseek-v4-pro': {
    peak: { input: 9, cacheRead: 0.3, cacheWrite: 9, output: 27 },
    offPeak: { input: 4.5, cacheRead: 0.15, cacheWrite: 4.5, output: 13.5 },
  },
}

/** Official footnotes: retired names are served and billed as Flash. */
const MODEL_ALIASES = {
  'deepseek-v4-flash': 'deepseek-flash',
  'deepseek-v4-flash-vision-exp': 'deepseek-flash',
}

const UNKNOWN_ROUTE = Object.freeze({ provider: '', model: '' })

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function safeInt(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function emptyBuckets() {
  return { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }
}

function addBuckets(left, right) {
  return {
    input: left.input + right.input,
    cacheRead: left.cacheRead + right.cacheRead,
    cacheWrite: left.cacheWrite + right.cacheWrite,
    output: left.output + right.output,
  }
}

function subtractBuckets(left, right) {
  return {
    input: Math.max(0, left.input - right.input),
    cacheRead: Math.max(0, left.cacheRead - right.cacheRead),
    cacheWrite: Math.max(0, left.cacheWrite - right.cacheWrite),
    output: Math.max(0, left.output - right.output),
  }
}

function bucketsEqual(left, right) {
  return left.input === right.input
    && left.cacheRead === right.cacheRead
    && left.cacheWrite === right.cacheWrite
    && left.output === right.output
}

function bucketTotal(buckets) {
  return buckets.input + buckets.cacheRead + buckets.cacheWrite + buckets.output
}

function routeKey(provider, model) {
  return `${provider}\u0000${model}`
}

function normalizedRoute(provider, model) {
  return {
    provider: typeof provider === 'string' ? provider : '',
    model: typeof model === 'string' ? model : '',
  }
}

function readNumber(value, fallback) {
  if (value === undefined || value === null) return fallback
  return finiteNonNegative(value) ? value : fallback
}

/**
 * Resolve one price tier, filling missing fields from a base tier or from the
 * uncached-input price. Returns undefined when the tier has no usable input or
 * output price.
 */
function resolveTier(raw, base) {
  if (raw !== undefined && !isObject(raw)) return undefined
  const input = readNumber(raw?.input, base?.input)
  const output = readNumber(raw?.output, base?.output)
  if (input === undefined || output === undefined) return undefined
  return {
    input,
    cacheRead: readNumber(raw?.cacheRead, base?.cacheRead ?? input),
    cacheWrite: readNumber(raw?.cacheWrite, base?.cacheWrite ?? input),
    output,
  }
}

function scaleTier(tier, factor) {
  return {
    input: tier.input * factor,
    cacheRead: tier.cacheRead * factor,
    cacheWrite: tier.cacheWrite * factor,
    output: tier.output * factor,
  }
}

/**
 * Build the effective model price table from built-in defaults plus Config
 * overrides. Invalid overrides are reported and skipped.
 * @param config - plugin config, optionally carrying `prices`.
 * @returns model id → { peak, offPeak } price tiers.
 */
export function resolvePrices(config) {
  const table = new Map()
  for (const [model, entry] of Object.entries(DEFAULT_PRICES)) {
    table.set(model, {
      peak: resolveTier(entry.peak, undefined),
      offPeak: resolveTier(entry.offPeak, undefined),
    })
  }
  const overrides = isObject(config) && isObject(config.prices) ? config.prices : {}
  for (const [rawModel, rawEntry] of Object.entries(overrides)) {
    const model = rawModel.trim().toLowerCase()
    if (model === '' || !isObject(rawEntry)) {
      console.warn(`[conversation-cost] ignoring price entry ${JSON.stringify(rawModel)}: expected an object under a model id`)
      continue
    }
    const base = table.get(model)
    let peak = resolveTier(rawEntry.peak, base?.peak)
    let offPeak = resolveTier(rawEntry.offPeak, base?.offPeak)
    if (peak === undefined && offPeak !== undefined) peak = scaleTier(offPeak, 2)
    if (offPeak === undefined && peak !== undefined) offPeak = scaleTier(peak, 0.5)
    if (peak === undefined || offPeak === undefined) {
      console.warn(`[conversation-cost] ignoring price entry ${JSON.stringify(rawModel)}: provide input/output prices for a new model`)
      continue
    }
    table.set(model, { peak, offPeak })
  }
  return table
}

/**
 * Look up one model's effective price.
 * @param table - resolved price table.
 * @param model - provider model id.
 * @returns the price tiers, or undefined for an unlisted model.
 */
export function lookupPrice(table, model) {
  if (typeof model !== 'string' || model.trim() === '') return undefined
  const normalized = model.trim().toLowerCase()
  const direct = table.get(normalized)
  if (direct !== undefined) return direct
  const alias = MODEL_ALIASES[normalized]
  return alias === undefined ? undefined : table.get(alias)
}

/**
 * Resolve the holiday set from the built-in 2026 list plus Config holidays.
 * @param config - plugin config, optionally carrying string `holidays`.
 * @returns ISO calendar dates in Beijing time.
 */
export function resolveHolidays(config) {
  const set = new Set(DEFAULT_HOLIDAYS)
  const extra = isObject(config) && Array.isArray(config.holidays) ? config.holidays : []
  for (const day of extra) {
    if (typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)) set.add(day)
  }
  return set
}

/**
 * Whether one request time falls in a DeepSeek peak billing window.
 * @param time - Unix epoch milliseconds of the request settlement event.
 * @param holidays - holiday dates in Beijing time.
 * @returns true for peak pricing, false for off-peak.
 */
export function isPeakTime(time, holidays) {
  const n = Number(time)
  if (!Number.isFinite(n)) return false
  const seconds = Math.floor(n / 1000)
  const beijing = new Date(n + 8 * 3600 * 1000)
  if (seconds >= WEEKEND_VALLEY_FROM_SEC) {
    const dayOfWeek = beijing.getUTCDay()
    if (dayOfWeek === 0 || dayOfWeek === 6) return false
  }
  if (seconds >= HOLIDAY_VALLEY_FROM_SEC) {
    const day = beijing.toISOString().slice(0, 10)
    if (holidays.has(day)) return false
  }
  const hour = beijing.getUTCHours()
  return PEAK_HOURS.some(([start, end]) => hour >= start && hour < end)
}

/** Exact provider-reported bucket accounting from one settled event. */
function usageOf(event) {
  const data = event.data
  if (!isObject(data)) return undefined
  if (event.type === 'assistant/message' && isObject(data.usage)) return data.usage
  if ((event.type === 'assistant/message' || event.type === 'assistant/attempt') && Array.isArray(data.stream)) {
    for (let index = data.stream.length - 1; index >= 0; index -= 1) {
      const record = data.stream[index]
      if (record?.type === 'chunk' && record.chunk?.type === 'usage' && isObject(record.chunk.usage)) {
        return record.chunk.usage
      }
    }
  }
  return undefined
}

function bucketsFrom(usage) {
  const read = value => (finiteNonNegative(value) ? value : 0)
  return {
    input: read(usage.inputTokens),
    cacheRead: read(usage.cacheReadTokens),
    cacheWrite: read(usage.cacheWriteTokens),
    output: read(usage.outputTokens),
  }
}

function routeFromHeader(data) {
  const config = data?.header?.config
  if (config === undefined || config === null) return undefined
  return normalizedRoute(config.provider, config.model)
}

function routeFromContext(data) {
  return normalizedRoute(data?.provider, data?.model)
}

function routeFromMessage(message) {
  if (message?.source?.kind !== 'model') return undefined
  return normalizedRoute(message.source.provider, message.source.model)
}

function sameSample(left, right) {
  return left.turn === right.turn
    && left.step === right.step
    && left.provider === right.provider
    && left.model === right.model
    && left.peak === right.peak
    && bucketsEqual(left.buckets, right.buckets)
}

function subtractSample(agg, sample) {
  const key = routeKey(sample.provider, sample.model)
  const existing = agg.routes[key]
  if (existing === undefined) return agg
  const tier = sample.peak ? 'peak' : 'offPeak'
  const nextRoute = {
    ...existing,
    [tier]: subtractBuckets(existing[tier], sample.buckets),
  }
  return { routes: { ...agg.routes, [key]: nextRoute } }
}

function addSample(agg, sample) {
  const key = routeKey(sample.provider, sample.model)
  const existing = agg.routes[key] ?? {
    provider: sample.provider,
    model: sample.model,
    peak: emptyBuckets(),
    offPeak: emptyBuckets(),
  }
  const tier = sample.peak ? 'peak' : 'offPeak'
  const nextRoute = {
    ...existing,
    [tier]: addBuckets(existing[tier], sample.buckets),
  }
  return { routes: { ...agg.routes, [key]: nextRoute } }
}

function emptyAgg() {
  return { routes: {} }
}

function initialState(inheritedEventCount) {
  const inherited = Number.isFinite(Number(inheritedEventCount)) ? Math.max(0, Math.trunc(Number(inheritedEventCount))) : 0
  return {
    inherited,
    route: null,
    lastAll: null,
    lastOwn: null,
    all: emptyAgg(),
    own: emptyAgg(),
  }
}

function routeEntryOf(event) {
  if (event.type === 'request/header') return routeFromHeader(event.data)
  if (event.type === 'request/context') return routeFromContext(event.data)
  return undefined
}

/**
 * Fold one committed Session event into the token-attribution state.
 * Mirrors token-meter's usage replacement semantics: a later settlement for
 * the same turn/step replaces the earlier attempt's buckets; retry-started
 * opens a fresh slot.
 */
function applyEvent(state, event, holidays) {
  if (!isObject(event) || typeof event.type !== 'string') return state

  if (event.type === 'request/header' || event.type === 'request/context') {
    const route = routeEntryOf(event)
    if (route === undefined) return state
    if (state.route !== null && state.route.provider === route.provider && state.route.model === route.model) return state
    return { ...state, route }
  }

  if (event.type === 'llm/retry-started') {
    const turn = Number(event.data?.turn)
    const step = Number(event.data?.step)
    if (!Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return state
    const clearAll = state.lastAll !== null && state.lastAll.turn === turn && state.lastAll.step === step
    const clearOwn = state.lastOwn !== null && state.lastOwn.turn === turn && state.lastOwn.step === step
    if (!clearAll && !clearOwn) return state
    return {
      ...state,
      lastAll: clearAll ? null : state.lastAll,
      lastOwn: clearOwn ? null : state.lastOwn,
    }
  }

  if (event.type !== 'assistant/message' && event.type !== 'assistant/attempt') return state
  const usage = usageOf(event)
  if (!isObject(usage)) return state
  const turn = Number(event.data?.turn)
  const step = Number(event.data?.step)
  if (!Number.isSafeInteger(turn) || !Number.isSafeInteger(step)) return state

  const eventRoute = event.type === 'assistant/message' ? routeFromMessage(event.data?.message) : undefined
  const route = eventRoute ?? state.route ?? UNKNOWN_ROUTE
  const sample = {
    turn,
    step,
    provider: route.provider,
    model: route.model,
    peak: isPeakTime(event.time, holidays),
    buckets: bucketsFrom(usage),
  }
  const ownEvent = !Number.isFinite(Number(event.seq)) || Number(event.seq) >= state.inherited

  // Whole-log attribution (root display) and own-suffix attribution (aggregation
  // into a parent conversation). Both share the same replacement semantics.
  let all = state.all
  let lastAll = state.lastAll
  let changed = false
  if (lastAll !== null && lastAll.turn === turn && lastAll.step === step) {
    if (!sameSample(lastAll, sample)) {
      all = addSample(subtractSample(all, lastAll), sample)
      lastAll = sample
      changed = true
    }
  } else {
    all = addSample(all, sample)
    lastAll = sample
    changed = true
  }

  let own = state.own
  let lastOwn = state.lastOwn
  if (ownEvent) {
    if (lastOwn !== null && lastOwn.turn === turn && lastOwn.step === step) {
      if (!sameSample(lastOwn, sample)) {
        own = addSample(subtractSample(own, lastOwn), sample)
        lastOwn = sample
        changed = true
      }
    } else {
      own = addSample(own, sample)
      lastOwn = sample
      changed = true
    }
  }

  if (!changed) return state
  return { ...state, all, lastAll, own, lastOwn }
}

function pricedBuckets(buckets, tier) {
  return {
    input: (buckets.input * tier.input) / 1_000_000,
    cacheRead: (buckets.cacheRead * tier.cacheRead) / 1_000_000,
    cacheWrite: (buckets.cacheWrite * tier.cacheWrite) / 1_000_000,
    output: (buckets.output * tier.output) / 1_000_000,
  }
}

function sumCost(cost) {
  return cost.input + cost.cacheRead + cost.cacheWrite + cost.output
}

function aggregateCost(agg, table) {
  const cost = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0 }
  const tokens = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0 }
  const unpricedModels = new Set()
  const models = []
  let peakCost = 0
  let offPeakCost = 0
  let unpricedTokens = 0

  const routes = isObject(agg?.routes) ? agg.routes : {}
  for (const entry of Object.values(routes)) {
    if (!isObject(entry)) continue
    const peakBuckets = isObject(entry.peak) ? entry.peak : emptyBuckets()
    const offPeakBuckets = isObject(entry.offPeak) ? entry.offPeak : emptyBuckets()
    const allBuckets = {
      input: (peakBuckets.input ?? 0) + (offPeakBuckets.input ?? 0),
      cacheRead: (peakBuckets.cacheRead ?? 0) + (offPeakBuckets.cacheRead ?? 0),
      cacheWrite: (peakBuckets.cacheWrite ?? 0) + (offPeakBuckets.cacheWrite ?? 0),
      output: (peakBuckets.output ?? 0) + (offPeakBuckets.output ?? 0),
    }
    const total = bucketTotal(allBuckets)
    if (!(total > 0)) continue
    const provider = typeof entry.provider === 'string' ? entry.provider : ''
    const model = typeof entry.model === 'string' ? entry.model : ''
    const price = lookupPrice(table, model)
    let routeCost = 0
    if (price !== undefined) {
      const peakPart = pricedBuckets(peakBuckets, price.peak)
      const offPeakPart = pricedBuckets(offPeakBuckets, price.offPeak)
      routeCost = sumCost(peakPart) + sumCost(offPeakPart)
      peakCost += sumCost(peakPart)
      offPeakCost += sumCost(offPeakPart)
      for (const key of BUCKET_KEYS) cost[key] += peakPart[key] + offPeakPart[key]
    } else {
      unpricedTokens += total
      unpricedModels.add(provider === '' && model === '' ? '' : `${provider}/${model}`)
    }
    for (const key of BUCKET_KEYS) tokens[key] += allBuckets[key]
    tokens.total += total
    models.push({
      provider,
      model,
      priced: price !== undefined,
      cost: routeCost,
      tokens: { ...allBuckets, total },
    })
  }
  cost.total = sumCost(cost)
  models.sort((left, right) => right.tokens.total - left.tokens.total
    || left.provider.localeCompare(right.provider)
    || left.model.localeCompare(right.model))
  const unpricedList = [...unpricedModels].map(value => value).sort()
  return {
    cost,
    tokens,
    peakCost,
    offPeakCost,
    unpricedTokens,
    unpricedModels: unpricedList.filter(value => value !== ''),
    models,
  }
}

function computeView(state, table) {
  return {
    version: VIEW_VERSION,
    currency: 'CNY',
    total: aggregateCost(state.all, table),
    own: aggregateCost(state.own, table),
  }
}

// ---- validation (the registry only calls schema.parse) ----

function invalid(where, message) {
  throw new Error(`conversationCost state invalid at ${where}: ${message}`)
}

function validateBuckets(value, where) {
  if (!isObject(value)) invalid(where, 'expected an object')
  for (const key of BUCKET_KEYS) {
    if (!finiteNonNegative(value[key])) invalid(`${where}.${key}`, 'expected a non-negative number')
  }
}

function validateSample(value, where) {
  if (value === null) return
  if (!isObject(value)) invalid(where, 'expected a sample or null')
  if (!safeInt(value.turn)) invalid(`${where}.turn`, 'expected a non-negative integer')
  if (!safeInt(value.step)) invalid(`${where}.step`, 'expected a non-negative integer')
  if (typeof value.provider !== 'string') invalid(`${where}.provider`, 'expected a string')
  if (typeof value.model !== 'string') invalid(`${where}.model`, 'expected a string')
  if (typeof value.peak !== 'boolean') invalid(`${where}.peak`, 'expected a boolean')
  validateBuckets(value.buckets, `${where}.buckets`)
}

function validateRoute(value, where) {
  if (value === null) return
  if (!isObject(value)) invalid(where, 'expected a route or null')
  if (typeof value.provider !== 'string') invalid(`${where}.provider`, 'expected a string')
  if (typeof value.model !== 'string') invalid(`${where}.model`, 'expected a string')
}

function validateAgg(value, where) {
  if (!isObject(value) || !isObject(value.routes)) invalid(where, 'expected an aggregator with routes')
  for (const [key, entry] of Object.entries(value.routes)) {
    const at = `${where}.routes[${JSON.stringify(key)}]`
    if (!isObject(entry)) invalid(at, 'expected an object')
    if (typeof entry.provider !== 'string') invalid(`${at}.provider`, 'expected a string')
    if (typeof entry.model !== 'string') invalid(`${at}.model`, 'expected a string')
    validateBuckets(entry.peak, `${at}.peak`)
    validateBuckets(entry.offPeak, `${at}.offPeak`)
  }
}

function validateState(value) {
  if (!isObject(value)) invalid('$', 'expected an object')
  if (!safeInt(value.inherited)) invalid('inherited', 'expected a non-negative integer')
  validateRoute(value.route === undefined ? null : value.route, 'route')
  validateSample(value.lastAll === undefined ? null : value.lastAll, 'lastAll')
  validateSample(value.lastOwn === undefined ? null : value.lastOwn, 'lastOwn')
  validateAgg(value.all, 'all')
  validateAgg(value.own, 'own')
  return value
}

function validateCost(value, where) {
  if (!isObject(value)) invalid(where, 'expected an object')
  for (const key of [...BUCKET_KEYS, 'total']) {
    if (!finiteNonNegative(value[key])) invalid(`${where}.${key}`, 'expected a non-negative number')
  }
}

function validatePart(value, where) {
  if (!isObject(value)) invalid(where, 'expected an object')
  validateCost(value.cost, `${where}.cost`)
  validateCost(value.tokens, `${where}.tokens`)
  for (const key of ['peakCost', 'offPeakCost', 'unpricedTokens']) {
    if (!finiteNonNegative(value[key])) invalid(`${where}.${key}`, 'expected a non-negative number')
  }
  if (!Array.isArray(value.unpricedModels) || value.unpricedModels.some(item => typeof item !== 'string')) {
    invalid(`${where}.unpricedModels`, 'expected a string array')
  }
  if (!Array.isArray(value.models)) invalid(`${where}.models`, 'expected an array')
  for (const [index, model] of value.models.entries()) {
    const at = `${where}.models[${index}]`
    if (!isObject(model)) invalid(at, 'expected an object')
    if (typeof model.provider !== 'string' || typeof model.model !== 'string') invalid(at, 'expected provider/model strings')
    if (typeof model.priced !== 'boolean') invalid(`${at}.priced`, 'expected a boolean')
    if (!finiteNonNegative(model.cost)) invalid(`${at}.cost`, 'expected a non-negative number')
    validateCost(model.tokens, `${at}.tokens`)
  }
}

function validateView(value) {
  if (!isObject(value)) invalid('view', 'expected an object')
  if (value.version !== VIEW_VERSION) invalid('view.version', `expected ${VIEW_VERSION}`)
  if (value.currency !== 'CNY') invalid('view.currency', 'expected CNY')
  validatePart(value.total, 'view.total')
  validatePart(value.own, 'view.own')
  return value
}

/**
 * Create the `conversationCost` projection definition.
 * @param config - plugin config passed by the Loader.
 * @returns the projection definition consumed by `ctx.sessionProjections.register`.
 */
export function createCostProjection(config = {}) {
  const table = resolvePrices(config)
  const holidays = resolveHolidays(config)
  return {
    key: PROJECTION_KEY,
    stateVersion: STATE_VERSION,
    stateSchema: { parse: validateState },
    init: (_header, inheritedEventCount) => initialState(inheritedEventCount),
    apply: (state, event) => applyEvent(state, event, holidays),
    wire: {
      viewSchema: { parse: validateView },
      view: state => computeView(state, table),
      summary: false,
    },
  }
}
