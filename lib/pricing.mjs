/**
 * Price-independent token attribution and CNY cost estimation for one Session.
 *
 * The Host projection accumulates provider-reported token buckets per
 * provider/model route, per peak/off-peak tier and per prompt-size bin. The
 * wire view prices those buckets with the current price table, so editing
 * prices never requires rewriting persisted projection state.
 *
 * Prices come from the built-in multi-vendor catalog (CNY per million tokens,
 * with USD catalog prices converted at a fixed configurable rate). Each price
 * entry carries a time schedule (DeepSeek/Bailian DeepSeek, ERNIE, SiliconFlow
 * or flat) and optional context-length bands.
 *
 * DeepSeek's official schedule (since 2026-08-23) bills weekends as off-peak,
 * and (since 2026-09-19) bills Chinese public holidays as off-peak. Events
 * before 2026-08-23 keep the weekday-hours rule for weekends.
 *
 * @module conversation-cost/pricing
 */
import { PRICE_BOOKS, RETIRED_MODELS, USD_TO_CNY } from './catalog.mjs'

export const PROJECTION_KEY = 'conversationCost'
export const STATE_VERSION = 2
export const VIEW_VERSION = 1

const BUCKET_KEYS = ['input', 'cacheRead', 'cacheWrite', 'output']

/**
 * Upper bounds (prompt tokens) of the fixed prompt-size histogram stored in
 * projection state. Bin 0 covers [0, edge0], bin i covers (edge[i-1], edge[i]],
 * and the last bin covers prompts above the final edge. Every built-in
 * context-price threshold must be one of these edges.
 */
export const PROMPT_BIN_EDGES = Object.freeze([
  32000, 64000, 100000, 128000, 198000, 199999, 200000, 256000, 272000, 512000, 1000000, 1048576, 2000000,
])
const BIN_COUNT = PROMPT_BIN_EDGES.length + 1

const SCHEDULES = ['deepseek', 'ernie', 'siliconflow', 'flat']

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

const UNKNOWN_ROUTE = Object.freeze({ provider: '', model: '' })

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNonNegative(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function finitePositive(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

function safeInt(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function emptyBuckets() {
  return { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }
}

function emptyBins() {
  return Array.from({ length: BIN_COUNT }, emptyBuckets)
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

// ---- price catalog resolution ----

/** Normalize a model id for lookup: case, dots, underscores and repeated dashes. */
function normalizeModelKey(value) {
  return value.trim().toLowerCase()
    .replace(/[_\s]+/g, '-')
    .replace(/\./g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
}

function normalizeProvider(value) {
  return typeof value === 'string'
    ? value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    : ''
}

const RETIRED_MODEL_SET = new Set(RETIRED_MODELS.map(value => normalizeModelKey(value)))

function providerMatches(provider, hint) {
  if (provider === '' || hint === '') return false
  if (provider === hint) return true
  if (provider.startsWith(`${hint}-`) || provider.endsWith(`-${hint}`)) return true
  return provider.split('-').includes(hint)
}

function convertRate(value, factor) {
  return finiteNonNegative(value) ? value * factor : undefined
}

function cloneBand(band) {
  return {
    upTo: band.upTo,
    input: band.input,
    cacheRead: band.cacheRead,
    cacheWrite: band.cacheWrite,
    output: band.output,
  }
}

function validateBands(bands, label) {
  if (!Array.isArray(bands) || bands.length === 0) {
    throw new Error(`conversation-cost price ${label} has no tier`)
  }
  let previous = 0
  for (const [index, band] of bands.entries()) {
    if (!isObject(band) || !finiteNonNegative(band.input) || !finiteNonNegative(band.cacheRead)
      || !finiteNonNegative(band.cacheWrite) || !finiteNonNegative(band.output)) {
      throw new Error(`conversation-cost price ${label} tier ${index} has invalid rates`)
    }
    const last = index === bands.length - 1
    if (last) {
      if (band.upTo !== Infinity) throw new Error(`conversation-cost price ${label} last tier must be unbounded`)
    } else if (!Number.isFinite(band.upTo) || band.upTo <= previous
      || !PROMPT_BIN_EDGES.includes(band.upTo)) {
      throw new Error(`conversation-cost price ${label} tier ${index} has unsupported upTo ${String(band.upTo)}`)
    }
    if (Number.isFinite(band.upTo)) previous = band.upTo
  }
  if (bands.length > 1 && bands[0].upTo === Infinity) {
    throw new Error(`conversation-cost price ${label} has only an unbounded tier`)
  }
}

function bandsByBin(bands) {
  return PROMPT_BIN_EDGES.concat(Infinity).map((upper) => {
    const band = bands.find(item => item.upTo >= upper)
    if (band === undefined) throw new Error('conversation-cost price tier does not cover prompt size')
    return band
  })
}

function finishPrice(peakBands, offPeakBands, label, schedule = 'deepseek') {
  validateBands(peakBands, label)
  validateBands(offPeakBands, label)
  if (!SCHEDULES.includes(schedule)) {
    throw new Error(`conversation-cost price ${label} has unsupported schedule ${JSON.stringify(schedule)}`)
  }
  return {
    schedule,
    peak: peakBands.map(cloneBand),
    offPeak: offPeakBands.map(cloneBand),
    peakByBin: bandsByBin(peakBands),
    offPeakByBin: bandsByBin(offPeakBands),
  }
}

/** Resolve one flat/tiered side of a built-in catalog entry. */
function resolveBuiltinBands(raw, defaultCurrency, rate, label) {
  if (!isObject(raw)) return undefined
  const currency = raw.currency ?? defaultCurrency
  if (currency !== 'CNY' && currency !== 'USD') {
    console.warn(`[conversation-cost] ignoring price ${label}: unsupported currency ${JSON.stringify(currency)}`)
    return undefined
  }
  const factor = currency === 'USD' ? rate : 1
  const rawBands = raw.tiers !== undefined ? raw.tiers : [raw]
  if (!Array.isArray(rawBands) || rawBands.length === 0) return undefined
  const bands = []
  for (const rawBand of rawBands) {
    if (!isObject(rawBand)) return undefined
    const input = convertRate(rawBand.input, factor)
    const output = convertRate(rawBand.output, factor)
    if (input === undefined || output === undefined) return undefined
    const cacheRead = rawBand.cacheRead === undefined ? input : convertRate(rawBand.cacheRead, factor)
    const cacheWrite = rawBand.cacheWrite === undefined ? input : convertRate(rawBand.cacheWrite, factor)
    if (cacheRead === undefined || cacheWrite === undefined) return undefined
    let upTo = rawBand.upTo === undefined ? Infinity : rawBand.upTo
    if (upTo !== Infinity && (!Number.isFinite(upTo) || upTo <= 0)) return undefined
    bands.push({ upTo, input, cacheRead, cacheWrite, output })
  }
  return bands
}

function resolveBuiltinPrice(entry, bookCurrency, rate, label, bookSchedule = 'deepseek') {
  if (!isObject(entry)) return undefined
  const currency = entry.currency ?? bookCurrency
  const schedule = entry.schedule ?? bookSchedule
  const hasTimeSplit = entry.peak !== undefined || entry.offPeak !== undefined
  if (hasTimeSplit) {
    const peakRaw = entry.peak ?? entry.offPeak
    const offPeakRaw = entry.offPeak ?? entry.peak
    if (!isObject(peakRaw) || !isObject(offPeakRaw)) return undefined
    const peak = resolveBuiltinBands({ ...peakRaw, currency: peakRaw.currency ?? currency }, currency, rate, `${label}.peak`)
    const offPeak = resolveBuiltinBands({ ...offPeakRaw, currency: offPeakRaw.currency ?? currency }, currency, rate, `${label}.offPeak`)
    if (peak === undefined || offPeak === undefined) return undefined
    return finishPrice(peak, offPeak, label, schedule)
  }
  const bands = resolveBuiltinBands(entry, currency, rate, label)
  if (bands === undefined) return undefined
  return finishPrice(bands, bands, label, schedule)
}

/** Merge raw override fields onto one base band (or a new unbounded band). */
function mergeBand(raw, base, factor) {
  const input = convertRate(raw.input, factor) ?? base?.input
  const output = convertRate(raw.output, factor) ?? base?.output
  if (input === undefined || output === undefined) return undefined
  const cacheRead = convertRate(raw.cacheRead, factor) ?? base?.cacheRead ?? input
  const cacheWrite = convertRate(raw.cacheWrite, factor) ?? base?.cacheWrite ?? input
  return {
    upTo: base?.upTo ?? Infinity,
    input,
    cacheRead,
    cacheWrite,
    output,
  }
}

function overrideBands(raw, baseBands, factor) {
  if (!isObject(raw)) return undefined
  if (baseBands !== undefined) {
    const merged = []
    for (const base of baseBands) {
      const band = mergeBand(raw, base, factor)
      if (band === undefined) return undefined
      merged.push(band)
    }
    return merged
  }
  const band = mergeBand(raw, undefined, factor)
  return band === undefined ? undefined : [band]
}

function scaleBands(bands, factor) {
  return bands.map(band => ({
    upTo: band.upTo,
    input: band.input * factor,
    cacheRead: band.cacheRead * factor,
    cacheWrite: band.cacheWrite * factor,
    output: band.output * factor,
  }))
}

/**
 * Resolve one user/config override on top of an optional base price.
 * Legacy `peak`/`offPeak` overrides keep their old semantics; flat fields
 * override every context band of the base (or create one flat band).
 */
function resolveOverride(rawEntry, basePrice, rate, label) {
  if (!isObject(rawEntry)) return undefined
  const schedule = basePrice?.schedule ?? 'deepseek'
  const currency = rawEntry.currency ?? 'CNY'
  if (currency !== 'CNY' && currency !== 'USD') {
    console.warn(`[conversation-cost] ignoring price ${label}: unsupported currency ${JSON.stringify(currency)}`)
    return undefined
  }
  const factor = currency === 'USD' ? rate : 1
  const hasTimeSplit = rawEntry.peak !== undefined || rawEntry.offPeak !== undefined
  if (hasTimeSplit) {
    let peak
    let offPeak
    if (basePrice !== undefined) {
      peak = rawEntry.peak === undefined ? basePrice.peak : overrideBands(rawEntry.peak, basePrice.peak, factor)
      offPeak = rawEntry.offPeak === undefined ? basePrice.offPeak : overrideBands(rawEntry.offPeak, basePrice.offPeak, factor)
    } else {
      peak = rawEntry.peak === undefined ? undefined : overrideBands(rawEntry.peak, undefined, factor)
      offPeak = rawEntry.offPeak === undefined ? undefined : overrideBands(rawEntry.offPeak, undefined, factor)
      if (peak === undefined && offPeak !== undefined) peak = scaleBands(offPeak, 2)
      if (offPeak === undefined && peak !== undefined) offPeak = scaleBands(peak, 0.5)
    }
    if (peak === undefined || offPeak === undefined) return undefined
    return finishPrice(peak, offPeak, label, schedule)
  }
  if (rawEntry.tiers !== undefined) {
    console.warn(`[conversation-cost] ignoring price ${label}: custom tiers are not supported; override flat or peak/offPeak fields instead`)
    return undefined
  }
  let peak
  let offPeak
  if (basePrice !== undefined) {
    peak = overrideBands(rawEntry, basePrice.peak, factor)
    offPeak = overrideBands(rawEntry, basePrice.offPeak, factor)
  } else {
    peak = overrideBands(rawEntry, undefined, factor)
    offPeak = peak
  }
  if (peak === undefined || offPeak === undefined) return undefined
  return finishPrice(peak, offPeak, label, schedule)
}

function providerBooksFor(table, provider) {
  if (provider === '') return []
  return table.providerBooks.filter(book => book.hints.some(hint => providerMatches(provider, hint)))
}

function customOverridesFor(table, provider) {
  if (provider === '') return undefined
  const direct = table.customProviders.get(provider)
  if (direct !== undefined) return direct
  for (const [key, map] of table.customProviders) {
    if (providerMatches(provider, key)) return map
  }
  return undefined
}

function builtinBaseFor(table, model) {
  const direct = table.get(model)
  if (direct !== undefined) return direct
  const alias = table.aliases.get(model)
  if (alias !== undefined) {
    const target = table.get(alias)
    if (target !== undefined) return target
  }
  for (const book of table.providerBooks) {
    const bookPrice = book.models.get(model)
    if (bookPrice !== undefined) return bookPrice
    const bookAlias = book.aliases.get(model)
    if (bookAlias !== undefined) {
      const target = book.models.get(bookAlias) ?? table.get(bookAlias)
      if (target !== undefined) return target
    }
  }
  return undefined
}

function resolveKey(table, key, provider, seen, depth) {
  if (depth > 8 || seen.has(key)) return undefined
  seen.add(key)
  const custom = customOverridesFor(table, provider)
  if (custom !== undefined && custom.has(key)) return custom.get(key)
  if (table.customGlobal.has(key)) return table.customGlobal.get(key)
  for (const book of providerBooksFor(table, provider)) {
    if (book.models.has(key)) return book.models.get(key)
    const alias = book.aliases.get(key)
    if (alias !== undefined) {
      const resolved = resolveKey(table, alias, provider, seen, depth + 1)
      if (resolved !== undefined) return resolved
    }
  }
  if (table.has(key)) return table.get(key)
  const alias = table.aliases.get(key)
  if (alias !== undefined) {
    const resolved = resolveKey(table, alias, provider, seen, depth + 1)
    if (resolved !== undefined) return resolved
  }
  return undefined
}

function stripSnapshotSuffix(key) {
  if (/(?:19|20)\d{2}-\d{2}-\d{2}$/.test(key)) return key.replace(/-(?:19|20)\d{2}-\d{2}-\d{2}$/, '')
  if (/(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/.test(key)) {
    return key.replace(/-(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/, '')
  }
  if (/-\d{4}$/.test(key)) return key.replace(/-\d{4}$/, '')
  return key
}

function modelCandidates(normalized) {
  const candidates = []
  const seen = new Set()
  const add = (value) => {
    if (value !== '' && !seen.has(value)) {
      seen.add(value)
      candidates.push(value)
    }
  }
  add(normalized)
  let stripped = normalized
  while (stripped.includes('/')) {
    stripped = stripped.slice(stripped.indexOf('/') + 1)
    add(stripped)
  }
  for (const base of [...candidates]) {
    let current = base
    for (;;) {
      const next = stripSnapshotSuffix(current)
      if (next === current) break
      current = next
      add(current)
    }
  }
  for (const base of [...candidates]) {
    for (const prefix of ['cmaas-', 'vanchin-', 'siliconflow-']) {
      if (base.startsWith(prefix)) add(base.slice(prefix.length))
    }
  }
  return candidates
}

/**
 * Build the effective model price table from built-in catalog plus Config
 * overrides. Invalid overrides are reported and skipped.
 * @param config - plugin config, optionally carrying `prices`,
 *   `providerPrices` and `usdToCny`.
 * @returns a Map of model key → resolved price (plus lookup metadata).
 */
export function resolvePrices(config) {
  const cfg = isObject(config) ? config : {}
  let rate = USD_TO_CNY
  if (cfg.usdToCny !== undefined) {
    if (finitePositive(cfg.usdToCny)) rate = cfg.usdToCny
    else console.warn('[conversation-cost] ignoring invalid usdToCny: expected a positive number')
  }

  const table = new Map()
  table.aliases = new Map()
  table.customGlobal = new Map()
  table.customProviders = new Map()
  table.providerBooks = []

  for (const book of PRICE_BOOKS) {
    const currency = book.currency ?? 'CNY'
    const schedule = book.schedule ?? 'deepseek'
    const models = new Map()
    for (const [rawModel, rawEntry] of Object.entries(book.models ?? {})) {
      const model = normalizeModelKey(rawModel)
      if (model === '') continue
      let price
      try {
        price = resolveBuiltinPrice(rawEntry, currency, rate, `${book.id}/${rawModel}`, schedule)
      } catch (error) {
        console.warn(`[conversation-cost] skipping built-in price ${book.id}/${rawModel}: ${error.message}`)
        continue
      }
      if (price === undefined) continue
      models.set(model, price)
    }
    const aliases = new Map()
    for (const [from, to] of Object.entries(book.aliases ?? {})) {
      aliases.set(normalizeModelKey(from), normalizeModelKey(to))
    }
    const hints = (book.providers ?? []).map(normalizeProvider).filter(hint => hint !== '')
    if (book.global === false) {
      table.providerBooks.push({ id: book.id, hints, models, aliases })
    } else {
      for (const [model, price] of models) {
        if (table.has(model)) console.warn(`[conversation-cost] built-in model price duplicated: ${model}`)
        table.set(model, price)
      }
      for (const [from, to] of aliases) table.aliases.set(from, to)
    }
  }

  const overrides = isObject(cfg.prices) ? cfg.prices : {}
  for (const [rawModel, rawEntry] of Object.entries(overrides)) {
    const model = normalizeModelKey(rawModel)
    if (model === '' || !isObject(rawEntry)) {
      console.warn(`[conversation-cost] ignoring price entry ${JSON.stringify(rawModel)}: expected an object under a model id`)
      continue
    }
    const base = builtinBaseFor(table, model)
    let price
    try {
      price = resolveOverride(rawEntry, base, rate, `config.prices[${rawModel}]`)
    } catch (error) {
      console.warn(`[conversation-cost] ignoring price entry ${JSON.stringify(rawModel)}: ${error.message}`)
      continue
    }
    if (price === undefined) {
      console.warn(`[conversation-cost] ignoring price entry ${JSON.stringify(rawModel)}: provide input/output prices for a new model`)
      continue
    }
    table.set(model, price)
    table.customGlobal.set(model, price)
  }

  if (isObject(cfg.providerPrices)) {
    for (const [rawProvider, rawModels] of Object.entries(cfg.providerPrices)) {
      const provider = normalizeProvider(rawProvider)
      if (provider === '' || !isObject(rawModels)) {
        console.warn(`[conversation-cost] ignoring providerPrices entry ${JSON.stringify(rawProvider)}: expected an object under a provider id`)
        continue
      }
      let map = table.customProviders.get(provider)
      if (map === undefined) {
        map = new Map()
        table.customProviders.set(provider, map)
      }
      for (const [rawModel, rawEntry] of Object.entries(rawModels)) {
        const model = normalizeModelKey(rawModel)
        if (model === '' || !isObject(rawEntry)) {
          console.warn(`[conversation-cost] ignoring provider price entry ${JSON.stringify(`${rawProvider}/${rawModel}`)}: expected an object under a model id`)
          continue
        }
        const base = lookupPrice(table, model, rawProvider)
        let price
        try {
          price = resolveOverride(rawEntry, base, rate, `config.providerPrices[${rawProvider}][${rawModel}]`)
        } catch (error) {
          console.warn(`[conversation-cost] ignoring provider price entry ${JSON.stringify(`${rawProvider}/${rawModel}`)}: ${error.message}`)
          continue
        }
        if (price === undefined) {
          console.warn(`[conversation-cost] ignoring provider price entry ${JSON.stringify(`${rawProvider}/${rawModel}`)}: provide input/output prices for a new model`)
          continue
        }
        map.set(model, price)
      }
    }
  }

  return table
}

/**
 * Look up one model's effective price for a route.
 * @param table - resolved price table.
 * @param model - provider model id.
 * @param provider - optional provider id for provider-specific books/overrides.
 * @returns the price tiers, or undefined for an unlisted model.
 */
export function lookupPrice(table, model, provider = '') {
  if (typeof model !== 'string' || model.trim() === '') return undefined
  const normalized = normalizeModelKey(model)
  if (normalized === '' || RETIRED_MODEL_SET.has(normalized)) return undefined
  const providerKey = normalizeProvider(provider)
  const candidates = modelCandidates(normalized)
  const custom = customOverridesFor(table, providerKey)
  if (custom !== undefined) {
    for (const candidate of candidates) {
      if (custom.has(candidate)) return custom.get(candidate)
    }
  }
  for (const candidate of candidates) {
    if (table.customGlobal.has(candidate)) return table.customGlobal.get(candidate)
  }
  for (const candidate of candidates) {
    const price = resolveKey(table, candidate, providerKey, new Set(), 0)
    if (price !== undefined) return price
  }
  return undefined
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

function schedulePeakTime(schedule, time, holidays) {
  const n = Number(time)
  if (!Number.isFinite(n)) return false
  if (schedule === 'flat') return false
  if (schedule === 'ernie' || schedule === 'siliconflow') {
    const beijing = new Date(n + 8 * 3600 * 1000)
    const hour = beijing.getUTCHours()
    if (schedule === 'ernie') return hour >= 8 && hour < 22
    return !(hour >= 2 && hour < 8)
  }
  return isPeakTime(time, holidays)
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

function promptBin(promptTokens) {
  for (let index = 0; index < PROMPT_BIN_EDGES.length; index += 1) {
    if (promptTokens <= PROMPT_BIN_EDGES[index]) return index
  }
  return PROMPT_BIN_EDGES.length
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
    && left.schedule === right.schedule
    && left.peak === right.peak
    && left.bin === right.bin
    && bucketsEqual(left.buckets, right.buckets)
}

function subtractSample(agg, sample) {
  const key = routeKey(sample.provider, sample.model)
  const existing = agg.routes[key]
  if (existing === undefined) return agg
  const tier = sample.peak ? 'peak' : 'offPeak'
  const bins = existing[tier].map((bucket, index) => (
    index === sample.bin ? subtractBuckets(bucket, sample.buckets) : bucket
  ))
  const nextRoute = { ...existing, [tier]: bins }
  return { routes: { ...agg.routes, [key]: nextRoute } }
}

function addSample(agg, sample) {
  const key = routeKey(sample.provider, sample.model)
  const existing = agg.routes[key] ?? {
    provider: sample.provider,
    model: sample.model,
    schedule: sample.schedule,
    peak: emptyBins(),
    offPeak: emptyBins(),
  }
  const tier = sample.peak ? 'peak' : 'offPeak'
  const bins = existing[tier].map((bucket, index) => (
    index === sample.bin ? addBuckets(bucket, sample.buckets) : bucket
  ))
  const nextRoute = { ...existing, [tier]: bins }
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
function applyEvent(state, event, holidays, scheduleOfRoute) {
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
  const schedule = scheduleOfRoute(route.provider, route.model)
  const buckets = bucketsFrom(usage)
  const promptTokens = buckets.input + buckets.cacheRead + buckets.cacheWrite
  const sample = {
    turn,
    step,
    provider: route.provider,
    model: route.model,
    schedule,
    peak: schedulePeakTime(schedule, event.time, holidays),
    bin: promptBin(promptTokens),
    buckets,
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

function sumBins(bins) {
  return bins.reduce((total, bucket) => addBuckets(total, bucket), emptyBuckets())
}

function isTimePriced(price) {
  return price.peakByBin.some((band, index) => {
    const other = price.offPeakByBin[index]
    return band.input !== other.input
      || band.cacheRead !== other.cacheRead
      || band.cacheWrite !== other.cacheWrite
      || band.output !== other.output
  })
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
    const peakBins = Array.isArray(entry.peak) ? entry.peak : []
    const offPeakBins = Array.isArray(entry.offPeak) ? entry.offPeak : []
    const peakBuckets = sumBins(peakBins)
    const offPeakBuckets = sumBins(offPeakBins)
    const allBuckets = addBuckets(peakBuckets, offPeakBuckets)
    const total = bucketTotal(allBuckets)
    if (!(total > 0)) continue
    const provider = typeof entry.provider === 'string' ? entry.provider : ''
    const model = typeof entry.model === 'string' ? entry.model : ''
    const price = lookupPrice(table, model, provider)
    let routeCost = 0
    if (price !== undefined) {
      const timePriced = isTimePriced(price)
      for (let bin = 0; bin < BIN_COUNT; bin += 1) {
        const peakPart = pricedBuckets(peakBins[bin] ?? emptyBuckets(), price.peakByBin[bin])
        const offPeakPart = pricedBuckets(offPeakBins[bin] ?? emptyBuckets(), price.offPeakByBin[bin])
        routeCost += sumCost(peakPart) + sumCost(offPeakPart)
        if (timePriced) {
          peakCost += sumCost(peakPart)
          offPeakCost += sumCost(offPeakPart)
        }
        for (const key of BUCKET_KEYS) cost[key] += peakPart[key] + offPeakPart[key]
      }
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

function validateBins(value, where) {
  if (!Array.isArray(value) || value.length !== BIN_COUNT) {
    invalid(where, `expected an array of ${BIN_COUNT} prompt-size buckets`)
  }
  for (const [index, bucket] of value.entries()) validateBuckets(bucket, `${where}[${index}]`)
}

function validateSample(value, where) {
  if (value === null) return
  if (!isObject(value)) invalid(where, 'expected a sample or null')
  if (!safeInt(value.turn)) invalid(`${where}.turn`, 'expected a non-negative integer')
  if (!safeInt(value.step)) invalid(`${where}.step`, 'expected a non-negative integer')
  if (typeof value.provider !== 'string') invalid(`${where}.provider`, 'expected a string')
  if (typeof value.model !== 'string') invalid(`${where}.model`, 'expected a string')
  if (!SCHEDULES.includes(value.schedule)) invalid(`${where}.schedule`, 'expected a known schedule')
  if (typeof value.peak !== 'boolean') invalid(`${where}.peak`, 'expected a boolean')
  if (!Number.isSafeInteger(value.bin) || value.bin < 0 || value.bin >= BIN_COUNT) {
    invalid(`${where}.bin`, `expected an integer between 0 and ${BIN_COUNT - 1}`)
  }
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
    if (!SCHEDULES.includes(entry.schedule)) invalid(`${at}.schedule`, 'expected a known schedule')
    validateBins(entry.peak, `${at}.peak`)
    validateBins(entry.offPeak, `${at}.offPeak`)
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
  const scheduleOfRoute = (provider, model) => lookupPrice(table, model, provider)?.schedule ?? 'deepseek'
  return {
    key: PROJECTION_KEY,
    stateVersion: STATE_VERSION,
    stateSchema: { parse: validateState },
    init: (_header, inheritedEventCount) => initialState(inheritedEventCount),
    apply: (state, event) => applyEvent(state, event, holidays, scheduleOfRoute),
    wire: {
      viewSchema: { parse: validateView },
      view: state => computeView(state, table),
      summary: false,
    },
  }
}
