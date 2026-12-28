/**
 * Built-in model price catalog.
 *
 * Every book lists one platform's prices. Books with `global: true` are
 * first-party vendor price lists and provide the default lookup for any
 * provider; a book with `global: false` only applies when the Session route's
 * provider matches one of its `providers` hints (for example Bailian reselling
 * several vendors' models at its own rates).
 *
 * Prices are per million tokens in the book's `currency` (USD books are
 * converted to CNY at `USD_TO_CNY`, overridable with config.usdToCny).
 * Context-length bands use `tiers` with `upTo` prompt-token bounds; the final
 * band must omit `upTo`. `peak` / `offPeak` split time-based prices; `schedule`
 * names the time rule used for that book (`deepseek` weekday windows by
 * default, `ernie` 08:00-22:00 Beijing, `siliconflow` 02:00-08:00 off-peak,
 * `flat` never peak). Omitted cache prices default to the uncached input price.
 *
 * Collected from official pricing pages on 2026-12-28. List prices are used;
 * limited-time discounts, Batch/Flex discounts, cache storage fees and
 * per-use charges are not included.
 */
export const USD_TO_CNY = 7.1

export const PRICE_BOOKS = [
  {
    id: 'deepseek',
    providers: ['deepseek'],
    currency: 'CNY',
    global: true,
    models: {
      'deepseek-flash': {
        peak: { input: 2, cacheRead: 0.04, output: 8 },
        offPeak: { input: 1, cacheRead: 0.02, output: 4 },
      },
      'deepseek-v4-pro': {
        peak: { input: 9, cacheRead: 0.3, output: 27 },
        offPeak: { input: 4.5, cacheRead: 0.15, output: 13.5 },
      },
    },
    aliases: {
      'deepseek-v4-flash': 'deepseek-flash',
      'deepseek-v4-flash-vision-exp': 'deepseek-flash',
    },
  },
  {
    id: 'qwen',
    providers: ['qwen', 'dashscope'],
    currency: 'CNY',
    global: true,
    models: {
      'qwen4-max': { input: 10, output: 30 },
      'qwen3.8-max': { input: 12, cacheRead: 1.5, cacheWrite: 15, output: 36 },
      'qwen3.8-max-0902': { input: 12, cacheRead: 1.5, cacheWrite: 15, output: 36 },
      'qwen3.7-max': { input: 12, cacheRead: 2.4, cacheWrite: 15, output: 36 },
      'qwen3.7-max-2026-06-08': { input: 12, cacheRead: 2.4, cacheWrite: 15, output: 36 },
      'qwen3.7-max-2026-05-20': { input: 12, cacheRead: 2.4, cacheWrite: 15, output: 36 },
      'qwen3.7-max-preview': { input: 12, output: 36 },
      'qwen3.7-max-2026-05-17': { input: 12, output: 36 },
      'qwen-max': { input: 2.4, cacheRead: 0.48, output: 9.6 },
      'qwen3.7-plus': {
        tiers: [
          { upTo: 256000, input: 2, cacheRead: 0.4, cacheWrite: 2.5, output: 8 },
          { input: 6, cacheRead: 1.2, cacheWrite: 7.5, output: 24 },
        ],
      },
      'qwen3.7-plus-2026-05-26': {
        tiers: [
          { upTo: 256000, input: 2, cacheRead: 0.4, cacheWrite: 2.5, output: 8 },
          { input: 6, cacheRead: 1.2, cacheWrite: 7.5, output: 24 },
        ],
      },
      'qwen3.6-plus': {
        tiers: [
          { upTo: 256000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 12 },
          { input: 8, cacheRead: 0.8, cacheWrite: 10, output: 48 },
        ],
      },
      'qwen3.6-plus-2026-04-02': {
        tiers: [
          { upTo: 256000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 12 },
          { input: 8, cacheRead: 0.8, cacheWrite: 10, output: 48 },
        ],
      },
      'qwen3.5-plus': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.08, cacheWrite: 1, output: 4.8 },
          { upTo: 256000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 12 },
          { input: 4, cacheRead: 0.4, cacheWrite: 5, output: 24 },
        ],
      },
      'qwen3.5-plus-2026-04-20': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.08, cacheWrite: 1, output: 4.8 },
          { upTo: 256000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 12 },
          { input: 4, cacheRead: 0.4, cacheWrite: 5, output: 24 },
        ],
      },
      'qwen3.5-plus-2026-02-15': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.08, cacheWrite: 1, output: 4.8 },
          { upTo: 256000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 12 },
          { input: 4, cacheRead: 0.4, cacheWrite: 5, output: 24 },
        ],
      },
      'qwen-plus': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 8 },
          { upTo: 256000, input: 2.4, cacheRead: 0.48, cacheWrite: 3, output: 24 },
          { input: 4.8, cacheRead: 0.96, cacheWrite: 6, output: 64 },
        ],
      },
      'qwen-plus-latest': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 8 },
          { upTo: 256000, input: 2.4, cacheRead: 0.48, cacheWrite: 3, output: 24 },
          { input: 4.8, cacheRead: 0.96, cacheWrite: 6, output: 64 },
        ],
      },
      'qwen-plus-2025-12-01': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 8 },
          { upTo: 256000, input: 2.4, cacheRead: 0.48, cacheWrite: 3, output: 24 },
          { input: 4.8, cacheRead: 0.96, cacheWrite: 6, output: 64 },
        ],
      },
      'qwen-plus-2025-07-14': { input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 8 },
      'qwen-plus-2025-04-28': { input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 8 },
      'qwen-plus-2025-01-25': { input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 2 },
      'qwen-plus-2025-01-12': { input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 2 },
      'qwen-plus-2024-12-20': { input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 2 },
      'qwen3.8-flash': { input: 0.8, cacheRead: 0.1, cacheWrite: 1.25, output: 2.7 },
      'qwen3.7-flash': {
        tiers: [
          { upTo: 32000, input: 0.2, cacheRead: 0.04, cacheWrite: 0.25, output: 0.8 },
          { upTo: 256000, input: 0.6, cacheRead: 0.12, cacheWrite: 0.75, output: 2.4 },
          { input: 1.2, cacheRead: 0.24, cacheWrite: 1.5, output: 4.8 },
        ],
      },
      'qwen3.7-flash-2026-07-15': {
        tiers: [
          { upTo: 32000, input: 0.2, cacheRead: 0.04, cacheWrite: 0.25, output: 0.8 },
          { upTo: 256000, input: 0.6, cacheRead: 0.12, cacheWrite: 0.75, output: 2.4 },
          { input: 1.2, cacheRead: 0.24, cacheWrite: 1.5, output: 4.8 },
        ],
      },
      'qwen3.6-flash': {
        tiers: [
          { upTo: 256000, input: 1.2, cacheRead: 0.12, cacheWrite: 1.5, output: 7.2 },
          { input: 4.8, cacheRead: 0.48, cacheWrite: 6, output: 28.8 },
        ],
      },
      'qwen3.6-flash-2026-04-16': {
        tiers: [
          { upTo: 256000, input: 1.2, cacheRead: 0.12, cacheWrite: 1.5, output: 7.2 },
          { input: 4.8, cacheRead: 0.48, cacheWrite: 6, output: 28.8 },
        ],
      },
      'qwen3.5-flash': {
        tiers: [
          { upTo: 128000, input: 0.2, cacheRead: 0.02, cacheWrite: 0.25, output: 2 },
          { upTo: 256000, input: 0.8, cacheRead: 0.08, cacheWrite: 1, output: 8 },
          { input: 1.2, cacheRead: 0.12, cacheWrite: 1.5, output: 12 },
        ],
      },
      'qwen3.5-flash-2026-02-23': {
        tiers: [
          { upTo: 128000, input: 0.2, cacheRead: 0.02, cacheWrite: 0.25, output: 2 },
          { upTo: 256000, input: 0.8, cacheRead: 0.08, cacheWrite: 1, output: 8 },
          { input: 1.2, cacheRead: 0.12, cacheWrite: 1.5, output: 12 },
        ],
      },
      'qwen-flash': {
        tiers: [
          { upTo: 128000, input: 0.15, cacheRead: 0.03, cacheWrite: 0.1875, output: 1.5 },
          { upTo: 256000, input: 0.6, cacheRead: 0.12, cacheWrite: 0.75, output: 6 },
          { input: 1.2, cacheRead: 0.24, cacheWrite: 1.5, output: 12 },
        ],
      },
      'qwen-flash-2025-07-28': {
        tiers: [
          { upTo: 128000, input: 0.15, cacheRead: 0.03, cacheWrite: 0.1875, output: 1.5 },
          { upTo: 256000, input: 0.6, cacheRead: 0.12, cacheWrite: 0.75, output: 6 },
          { input: 1.2, cacheRead: 0.24, cacheWrite: 1.5, output: 12 },
        ],
      },
      'qwen-long': { input: 0.5, output: 2 },
      'qwen3-vl-plus': {
        tiers: [
          { upTo: 32000, input: 1, cacheRead: 0.2, cacheWrite: 1.25, output: 10 },
          { upTo: 128000, input: 1.5, cacheRead: 0.3, cacheWrite: 1.875, output: 15 },
          { input: 3, cacheRead: 0.6, cacheWrite: 3.75, output: 30 },
        ],
      },
      'qwen3.5-ocr': { input: 0.5, output: 2 },
      'qwen-vl-ocr': { input: 0.3, output: 0.5 },
      'qwen-vl-ocr-2025-11-20': { input: 0.3, output: 0.5 },
      'qwen-vl-ocr-2024-10-28': { input: 5, output: 5 },
      'qwen3-coder-flash': {
        tiers: [
          { upTo: 32000, input: 1, cacheRead: 0.2, cacheWrite: 1.25, output: 4 },
          { upTo: 128000, input: 1.5, cacheRead: 0.3, cacheWrite: 1.875, output: 6 },
          { upTo: 256000, input: 2.5, cacheRead: 0.5, cacheWrite: 3.125, output: 10 },
          { input: 5, cacheRead: 1, cacheWrite: 6.25, output: 25 },
        ],
      },
      'qwen3-coder-flash-2025-07-28': {
        tiers: [
          { upTo: 32000, input: 1, cacheRead: 0.2, cacheWrite: 1.25, output: 4 },
          { upTo: 128000, input: 1.5, cacheRead: 0.3, cacheWrite: 1.875, output: 6 },
          { upTo: 256000, input: 2.5, cacheRead: 0.5, cacheWrite: 3.125, output: 10 },
          { input: 5, cacheRead: 1, cacheWrite: 6.25, output: 25 },
        ],
      },
      'qwen-mt-plus': { input: 1.8, output: 5.4 },
      'qwen-mt-flash': { input: 0.7, output: 1.95 },
      'qwen-mt-lite': { input: 0.6, output: 1.6 },
      'qwen-doc-turbo': { input: 0.6, cacheRead: 0.12, cacheWrite: 0.75, output: 1 },
      'qwen-deep-research': { input: 54, output: 163 },
      'qwen-deep-research-2025-12-15': { input: 79, output: 236 },
      'tongyi-xiaomi-analysis-flash': { input: 0.2, cacheRead: 0.04, output: 0.4 },
      'tongyi-xiaomi-analysis-pro': { input: 1, cacheRead: 0.2, output: 2.7 },
      'qwen4-35b-a3b': { input: 0.4, cacheRead: 0.02, cacheWrite: 0.5, output: 2.4 },
      'qwen3.8-2.4t-a95b': { input: 12, cacheRead: 1.5, cacheWrite: 15, output: 36 },
      'qwen3.8-27b': { input: 3, cacheRead: 0.6, cacheWrite: 3.75, output: 12 },
      'qwen3.6-35b-a3b': { input: 1.8, output: 10.8 },
      'qwen3.6-27b': { input: 3, output: 18 },
      'qwen3.5-397b-a17b': {
        tiers: [
          { upTo: 128000, input: 1.2, cacheRead: 0.24, output: 7.2 },
          { input: 3, cacheRead: 0.6, output: 18 },
        ],
      },
      'qwen3.5-122b-a10b': {
        tiers: [
          { upTo: 128000, input: 0.8, cacheRead: 0.16, output: 6.4 },
          { input: 2, cacheRead: 0.4, output: 16 },
        ],
      },
      'qwen3.5-27b': {
        tiers: [
          { upTo: 128000, input: 0.6, cacheRead: 0.12, output: 4.8 },
          { input: 1.8, cacheRead: 0.36, output: 14.4 },
        ],
      },
      'qwen3.5-35b-a3b': {
        tiers: [
          { upTo: 128000, input: 0.4, cacheRead: 0.08, output: 3.2 },
          { input: 1.6, cacheRead: 0.32, output: 12.8 },
        ],
      },
      'qwen3.8-omni-flash': { input: 0.8, cacheRead: 0.1, output: 2.7 },
      'qwen-plus-character': { input: 0.8, cacheRead: 0.16, cacheWrite: 1, output: 2 },
      'qwen-flash-character': { input: 0.25, cacheRead: 0.05, output: 1.5 },
      'qwen-flash-character-2026-02-26': { input: 0.18, cacheRead: 0.036, output: 1.5 },
      'gui-plus': { input: 1.5, output: 4.5 },
      'gui-plus-2026-02-26': { input: 1.5, output: 4.5 },
      'tongyi-intent-detect-v3': { input: 0.4, output: 1 },
    },
  },
  {
    id: 'zhipu',
    providers: ['zhipu', 'bigmodel'],
    currency: 'CNY',
    global: true,
    models: {
      'glm-5.4': { input: 8, cacheRead: 2, output: 28 },
      'glm-5.3': { input: 8, cacheRead: 2, output: 28 },
      'glm-5.3-flash': { input: 0.8, cacheRead: 0.23, output: 2.8 },
      'glm-5.3-flashx': { input: 2, cacheRead: 0.57, output: 7 },
      'glm-5.2': { input: 8, cacheRead: 2, output: 28 },
      'glm-5.1': {
        tiers: [
          { upTo: 32000, input: 6, cacheRead: 1.3, output: 24 },
          { input: 8, cacheRead: 2, output: 28 },
        ],
      },
      'glm-5': {
        tiers: [
          { upTo: 32000, input: 4, cacheRead: 1, output: 18 },
          { input: 6, cacheRead: 1.5, output: 22 },
        ],
      },
    },
  },
  {
    id: 'moonshot',
    providers: ['moonshot', 'kimi'],
    currency: 'CNY',
    global: true,
    models: {
      'kimi-k3.1-pro': { input: 13, cacheRead: 1.3, output: 68 },
      'kimi-k3.1-pro-highspeed': { input: 26, cacheRead: 1.3, output: 136 },
      'kimi-k3': { input: 20, cacheRead: 2, output: 100 },
      'kimi-k2.7-code': { input: 6.5, cacheRead: 1.3, output: 27 },
      'kimi-k2.7-code-highspeed': { input: 13, cacheRead: 2.6, output: 54 },
      'kimi-k2.6': { input: 6.5, cacheRead: 1.1, output: 27 },
      'kimi-k2.5': { input: 4, cacheRead: 0.8, output: 21 },
      'kimi-k2.8-preview': { input: 6.5, cacheRead: 1.7, output: 27 },
    },
  },
  {
    id: 'minimax',
    providers: ['minimax'],
    currency: 'CNY',
    global: true,
    models: {
      'MiniMax-M4': { input: 5, cacheRead: 0.3, output: 20 },
      'MiniMax-M4-Highspeed': { input: 10, cacheRead: 0.6, output: 40 },
      'MiniMax-M3.1-Flash': { input: 1, cacheRead: 0.1, output: 4 },
      'MiniMax-M3': {
        tiers: [
          { upTo: 512000, input: 2.1, cacheRead: 0.42, output: 8.4 },
          { input: 4.2, cacheRead: 0.84, output: 16.8 },
        ],
      },
      'MiniMax-M2.7': { input: 2.1, cacheRead: 0.42, cacheWrite: 2.625, output: 8.4 },
      'MiniMax-M2.5': { input: 2.1, cacheRead: 0.21, cacheWrite: 2.625, output: 8.4 },
      'MiniMax-M2.1': { input: 2.1, cacheRead: 0.21, cacheWrite: 2.625, output: 8.4 },
    },
  },
  {
    id: 'stepfun',
    providers: ['stepfun'],
    currency: 'CNY',
    global: true,
    models: {
      'step-5': { input: 7, cacheRead: 0.7, output: 20 },
      'step-5-preview': { input: 7, cacheRead: 0.7, output: 20 },
      'step-3.7-flash': { input: 1.35, cacheRead: 0.27, output: 8.1 },
    },
  },
  {
    id: 'volcengine',
    providers: ['volcengine', 'volc', 'ark', 'doubao', 'bytedance'],
    currency: 'CNY',
    global: true,
    models: {
      'Doubao-Seed-Evolving': { input: 3, cacheRead: 0.15, output: 15 },
      'Doubao-Seed-2.2-turbo': { input: 3, cacheRead: 0.15, output: 15 },
      'Coze-2.2-turbo': { input: 3, cacheRead: 0.15, output: 15 },
      'Doubao-Seed-2.1-pro': { input: 6, cacheRead: 1.2, output: 30 },
      'Doubao-Seed-2.1-lite': { input: 0.8, cacheRead: 0.16, output: 2.7 },
      'Doubao-Seed-2.1-turbo': { input: 3, cacheRead: 0.6, output: 15 },
      'Doubao-Seed-2.0-pro': {
        tiers: [
          { upTo: 32000, input: 3.2, cacheRead: 0.64, output: 16 },
          { upTo: 128000, input: 4.8, cacheRead: 0.96, output: 24 },
          { input: 9.6, cacheRead: 1.92, output: 48 },
        ],
      },
      'Doubao-Seed-2.0-lite': {
        tiers: [
          { upTo: 32000, input: 0.6, cacheRead: 0.12, output: 3.6 },
          { upTo: 128000, input: 0.9, cacheRead: 0.18, output: 5.4 },
          { input: 1.8, cacheRead: 0.36, output: 10.8 },
        ],
      },
      'Doubao-Seed-2.0-mini': {
        tiers: [
          { upTo: 32000, input: 0.2, cacheRead: 0.04, output: 2 },
          { upTo: 128000, input: 0.4, cacheRead: 0.08, output: 4 },
          { input: 0.8, cacheRead: 0.16, output: 8 },
        ],
      },
      'Doubao-Seed-Character': {
        tiers: [
          { upTo: 32000, input: 0.8, cacheRead: 0.16, output: 2 },
          { input: 1.2, cacheRead: 0.16, output: 6 },
        ],
      },
      'Doubao-Seed-Translation': { input: 1.2, output: 3.6 },
    },
  },
  {
    id: 'baidu',
    providers: ['baidu', 'qianfan', 'ernie'],
    currency: 'CNY',
    schedule: 'ernie',
    global: true,
    models: {
      'ERNIE-5.5-Flash': {
        peak: { input: 2, cacheRead: 0.2, output: 4 },
        offPeak: { input: 1, cacheRead: 0.1, output: 2 },
      },
      'ERNIE-5.5-Flash-Preview': {
        peak: { input: 2, cacheRead: 0.2, output: 4 },
        offPeak: { input: 1, cacheRead: 0.1, output: 2 },
      },
    },
  },
  {
    id: 'tencent',
    providers: ['tencent', 'hunyuan', 'tokenhub'],
    currency: 'CNY',
    global: true,
    models: {
      'hy4-flash': { input: 0.5, cacheRead: 0.02, output: 2 },
      'hy4': { input: 6, cacheRead: 0.3, output: 18 },
      'hy3': { input: 1, cacheRead: 0.25, output: 4 },
      'hy-mt3-pro': { input: 0.5, output: 2 },
      'hy-mt3-plus': { input: 0.5, output: 2 },
      'hy-mt3-lite': { input: 0.3, output: 1.2 },
      'hunyuan-role-latest': { input: 2.4, output: 9.6 },
      'hy-role': { input: 2.4, output: 9.6 },
    },
  },
  {
    id: 'mimo',
    providers: ['mimo', 'xiaomi'],
    currency: 'CNY',
    global: true,
    models: {
      'mimo-v2.6-pro': { input: 3, cacheRead: 0.025, output: 6 },
      'mimo-v2.6-flash': { input: 1, cacheRead: 0.02, output: 2 },
      'mimo-v2.6-pro-ultraspeed': { input: 30, cacheRead: 0.25, output: 60 },
    },
  },
  {
    id: 'siliconflow',
    providers: ['siliconflow', 'silicon-flow'],
    currency: 'CNY',
    schedule: 'siliconflow',
    global: true,
    models: {
      'deepseek-ai/DeepSeek-V4.1-Flash': {
        peak: { input: 2, cacheRead: 0.04, output: 8 },
        offPeak: { input: 1, cacheRead: 0.02, output: 4 },
      },
      'deepseek-ai/DeepSeek-V4-Flash': {
        peak: { input: 3, cacheRead: 0.3, output: 9 },
        offPeak: { input: 1.5, cacheRead: 0.15, output: 4.5 },
      },
      'deepseek-ai/DeepSeek-V4-Pro': { input: 12, cacheRead: 1, output: 24 },
      'deepseek-ai/DeepSeek-V3.2': { input: 4, cacheRead: 0.4, output: 6 },
      'deepseek-ai/DeepSeek-V3.1-Terminus': { input: 4, cacheRead: 0.4, output: 12 },
    },
  },
  {
    id: 'openai',
    providers: ['openai'],
    currency: 'USD',
    global: true,
    models: {
      'gpt-6.3-astra': {
        tiers: [
          { upTo: 272000, input: 8, cacheRead: 0.4, cacheWrite: 10, output: 40 },
          { input: 16, cacheRead: 0.8, cacheWrite: 20, output: 60 },
        ],
      },
      'gpt-6.2-sol': {
        tiers: [
          { upTo: 272000, input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
          { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 15 },
        ],
      },
      'gpt-6.1-terra': {
        tiers: [
          { upTo: 272000, input: 1, cacheRead: 0.05, cacheWrite: 1.25, output: 5 },
          { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 7.5 },
        ],
      },
      'gpt-6-luna': {
        tiers: [
          { upTo: 272000, input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 },
          { input: 0.2, cacheRead: 0.02, cacheWrite: 0.25, output: 0.75 },
        ],
      },
      'gpt-6.2-astra': {
        tiers: [
          { upTo: 272000, input: 8, cacheRead: 0.4, cacheWrite: 10, output: 40 },
          { input: 16, cacheRead: 0.8, cacheWrite: 20, output: 60 },
        ],
      },
      'gpt-6-astra': {
        tiers: [
          { upTo: 272000, input: 10, cacheRead: 1, cacheWrite: 12.5, output: 50 },
          { input: 20, cacheRead: 2, cacheWrite: 25, output: 75 },
        ],
      },
      'gpt-6.1-sol': {
        tiers: [
          { upTo: 272000, input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
          { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 15 },
        ],
      },
      'gpt-6-sol': {
        tiers: [
          { upTo: 272000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
          { input: 4, cacheRead: 0.4, cacheWrite: 5, output: 15 },
        ],
      },
      'gpt-5.6-sol': {
        tiers: [
          { upTo: 272000, input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 30 },
          { input: 10, cacheRead: 1, cacheWrite: 12.5, output: 45 },
        ],
      },
      'gpt-5.6-terra': {
        tiers: [
          { upTo: 272000, input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 12 },
          { input: 4, cacheRead: 0.4, cacheWrite: 5, output: 18 },
        ],
      },
      'gpt-5.6-luna': {
        tiers: [
          { upTo: 272000, input: 0.2, cacheRead: 0.02, cacheWrite: 0.25, output: 1.2 },
          { input: 0.4, cacheRead: 0.04, cacheWrite: 0.5, output: 1.8 },
        ],
      },
      'gpt-5.5': {
        tiers: [
          { upTo: 272000, input: 5, cacheRead: 0.5, output: 30 },
          { input: 10, cacheRead: 1, output: 45 },
        ],
      },
      'gpt-5.5-pro': {
        tiers: [
          { upTo: 272000, input: 30, output: 180 },
          { input: 60, output: 270 },
        ],
      },
      'gpt-5.4': {
        tiers: [
          { upTo: 272000, input: 2.5, cacheRead: 0.25, output: 15 },
          { input: 5, cacheRead: 0.5, output: 22.5 },
        ],
      },
      'gpt-5.4-pro': {
        tiers: [
          { upTo: 272000, input: 30, output: 180 },
          { input: 60, output: 270 },
        ],
      },
      'gpt-5.4-mini': { input: 0.75, cacheRead: 0.075, output: 4.5 },
      'gpt-5.4-nano': { input: 0.2, cacheRead: 0.02, output: 1.25 },
      'gpt-5.2': { input: 1.75, cacheRead: 0.175, output: 14 },
      'gpt-5.2-pro': { input: 21, output: 168 },
      'gpt-5.1': { input: 1.25, cacheRead: 0.125, output: 10 },
      'gpt-4.1': { input: 2, cacheRead: 0.5, output: 8 },
      'gpt-4.1-mini': { input: 0.4, cacheRead: 0.1, output: 1.6 },
      'gpt-4o': { input: 2.5, cacheRead: 1.25, output: 10 },
      'gpt-4o-mini': { input: 0.15, cacheRead: 0.075, output: 0.6 },
      'gpt-5.3-codex': { input: 1.75, cacheRead: 0.175, output: 14 },
    },
    aliases: {
      'gpt-5.6': 'gpt-5.6-sol',
    },
  },
  {
    id: 'anthropic',
    providers: ['anthropic', 'claude'],
    currency: 'USD',
    global: true,
    models: {
      'claude-fable-5-2': { input: 8, cacheRead: 0.2, cacheWrite: 10, output: 40 },
      'claude-opus-5-6': { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20 },
      'claude-sonnet-5-6': { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
      'claude-haiku-5-5': {
        tiers: [
          { upTo: 100000, input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 },
          { input: 0.5, cacheRead: 0.05, cacheWrite: 0.625, output: 2.5 },
        ],
      },
      'claude-mythos-5-2': { input: 8, cacheRead: 0.2, cacheWrite: 10, output: 40 },
      'claude-opus-5-5': { input: 4, cacheRead: 0.2, cacheWrite: 5, output: 20 },
      'claude-opus-5': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
      'claude-sonnet-5-5': { input: 2, cacheRead: 0.1, cacheWrite: 2.5, output: 10 },
      'claude-sonnet-5': { input: 2, cacheRead: 0.2, cacheWrite: 2.5, output: 10 },
      'claude-opus-4-8': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
      'claude-opus-4-7': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
      'claude-opus-4-6': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
      'claude-sonnet-4-6': { input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15 },
      'claude-haiku-4-5': { input: 1, cacheRead: 0.1, cacheWrite: 1.25, output: 5 },
      'claude-fable-5-1': { input: 10, cacheRead: 0.25, cacheWrite: 12.5, output: 50 },
      'claude-mythos-5-1': { input: 10, cacheRead: 0.25, cacheWrite: 12.5, output: 50 },
      'claude-fable-5': { input: 10, cacheRead: 1, cacheWrite: 12.5, output: 50 },
      'claude-mythos-5': { input: 10, cacheRead: 1, cacheWrite: 12.5, output: 50 },
      'claude-opus-4-5': { input: 5, cacheRead: 0.5, cacheWrite: 6.25, output: 25 },
      'claude-sonnet-4-5': { input: 3, cacheRead: 0.3, cacheWrite: 3.75, output: 15 },
    },
  },
  {
    id: 'google',
    providers: ['google', 'gemini', 'vertex'],
    currency: 'USD',
    global: true,
    models: {
      'gemini-4-carbon': { input: 4, cacheRead: 0.2, cacheWrite: 0, output: 20 },
      'gemini-4-neon': { input: 3, cacheRead: 0.15, cacheWrite: 0, output: 15 },
      'gemini-helium': { input: 1.5, cacheRead: 0.075, cacheWrite: 0, output: 7.5 },
      'gemini-4-hydrogen': { input: 1.5, cacheRead: 0.075, cacheWrite: 0, output: 7.5 },
      'gemini-3.8-flash': { input: 1.5, cacheRead: 0.15, cacheWrite: 0, output: 7.5 },
      'gemini-3.6-flash': { input: 1.5, cacheRead: 0.15, cacheWrite: 0, output: 7.5 },
      'gemini-3-flash-preview': { input: 0.5, cacheRead: 0.05, cacheWrite: 0, output: 3 },
      'gemini-3.5-flash-lite': { input: 0.3, cacheRead: 0.03, cacheWrite: 0, output: 2.5 },
      'gemini-3.1-flash-lite': { input: 0.25, cacheRead: 0.025, cacheWrite: 0, output: 1.5 },
      'gemini-2.5-flash-lite': { input: 0.1, cacheRead: 0.01, cacheWrite: 0, output: 0.4 },
      'gemini-3.1-pro-preview': {
        tiers: [
          { upTo: 200000, input: 2, cacheRead: 0.2, cacheWrite: 0, output: 12 },
          { input: 4, cacheRead: 0.4, cacheWrite: 0, output: 18 },
        ],
      },
    },
    aliases: {
      'gemini-3.1-pro-preview-customtools': 'gemini-3.1-pro-preview',
      'gemini-4-argon': 'gemini-4-carbon',
      'gemini-2.5-pro': 'gemini-3.8-flash',
      'gemini-2.5-flash': 'gemini-3.8-flash',
    },
  },
  {
    id: 'xai',
    providers: ['xai', 'x-ai', 'grok'],
    currency: 'USD',
    global: true,
    models: {
      'grok-4.7': {
        tiers: [
          { upTo: 199999, input: 2, cacheRead: 0.5, cacheWrite: 0, output: 6 },
          { input: 4, cacheRead: 1, cacheWrite: 0, output: 12 },
        ],
      },
      'grok-4.6': {
        tiers: [
          { upTo: 199999, input: 2, cacheRead: 0.5, cacheWrite: 0, output: 6 },
          { input: 4, cacheRead: 1, cacheWrite: 0, output: 12 },
        ],
      },
      'grok-4.5': {
        tiers: [
          { upTo: 199999, input: 2, cacheRead: 0.3, cacheWrite: 0, output: 6 },
          { input: 4, cacheRead: 0.6, cacheWrite: 0, output: 12 },
        ],
      },
      'grok-4.20-0309-reasoning': {
        tiers: [
          { upTo: 199999, input: 1.25, cacheRead: 0.2, cacheWrite: 0, output: 2.5 },
          { input: 2.5, cacheRead: 0.4, cacheWrite: 0, output: 5 },
        ],
      },
      'grok-4.20-0309-non-reasoning': {
        tiers: [
          { upTo: 199999, input: 1.25, cacheRead: 0.2, cacheWrite: 0, output: 2.5 },
          { input: 2.5, cacheRead: 0.4, cacheWrite: 0, output: 5 },
        ],
      },
      'grok-4.20-multi-agent-0309': {
        tiers: [
          { upTo: 199999, input: 1.25, cacheRead: 0.2, cacheWrite: 0, output: 2.5 },
          { input: 2.5, cacheRead: 0.4, cacheWrite: 0, output: 5 },
        ],
      },
    },
    aliases: {
      'grok-4.7-latest': 'grok-4.7',
      'grok-4.6-latest': 'grok-4.6',
      'grok-4.5-latest': 'grok-4.5',
      'grok-4.20': 'grok-4.20-0309-reasoning',
      'grok-4.20-reasoning-latest': 'grok-4.20-0309-reasoning',
      'grok-4.20-non-reasoning-latest': 'grok-4.20-0309-non-reasoning',
    },
  },
  {
    id: 'mistral',
    providers: ['mistral'],
    currency: 'USD',
    global: true,
    models: {
      'mistral-large-latest': { input: 0.7, cacheRead: 0.07, cacheWrite: 0, output: 2.1 },
      'mistral-large-4-0': { input: 0.7, cacheRead: 0.07, cacheWrite: 0, output: 2.1 },
      'mistral-large-4': { input: 0.7, cacheRead: 0.07, cacheWrite: 0, output: 2.1 },
      'mistral-large-2512': { input: 0.5, cacheRead: 0.05, cacheWrite: 0, output: 1.5 },
      'mistral-large-3-25-12': { input: 0.5, cacheRead: 0.05, cacheWrite: 0, output: 1.5 },
      'mistral-large-3': { input: 0.5, cacheRead: 0.05, cacheWrite: 0, output: 1.5 },
      'mistral-medium-latest': { input: 1.5, cacheRead: 0.15, cacheWrite: 0, output: 7.5 },
      'mistral-medium-3-5-26-04': { input: 1.5, cacheRead: 0.15, cacheWrite: 0, output: 7.5 },
      'mistral-medium-3-5': { input: 1.5, cacheRead: 0.15, cacheWrite: 0, output: 7.5 },
      'codestral-latest': { input: 0.3, cacheRead: 0.03, cacheWrite: 0, output: 0.9 },
      'codestral-2508': { input: 0.3, cacheRead: 0.03, cacheWrite: 0, output: 0.9 },
      'mistral-5-flash': { input: 0.21, cacheRead: 0.025, cacheWrite: 0, output: 0.6 },
      'mistral-5-0-flash': { input: 0.21, cacheRead: 0.025, cacheWrite: 0, output: 0.6 },
      'mistral-5-nano': { input: 0.105, cacheRead: 0.0125, cacheWrite: 0, output: 0.3 },
      'mistral-5-0-nano': { input: 0.105, cacheRead: 0.0125, cacheWrite: 0, output: 0.3 },
      'magistral-medium-latest': { input: 2, cacheRead: 0.2, cacheWrite: 0, output: 5 },
      'devstral-latest': { input: 0.4, cacheRead: 0.04, cacheWrite: 0, output: 2 },
      'devstral-2512': { input: 0.4, cacheRead: 0.04, cacheWrite: 0, output: 2 },
    },
  },
  {
    id: 'bailian',
    providers: ['bailian', 'dashscope', 'aliyun', 'alibaba', 'modelstudio', 'model-studio'],
    currency: 'CNY',
    global: false,
    models: {
      'deepseek-v4.1-flash-1017': {
        peak: { input: 2, cacheRead: 0.04, output: 8 },
        offPeak: { input: 1, cacheRead: 0.02, output: 4 },
      },
      'deepseek-v4.1-flash-1214': {
        peak: { input: 2, cacheRead: 0.04, output: 8 },
        offPeak: { input: 1, cacheRead: 0.02, output: 4 },
      },
      'deepseek-v4.1-flash': {
        peak: { input: 2, cacheRead: 0.04, output: 8 },
        offPeak: { input: 1, cacheRead: 0.02, output: 4 },
      },
      'deepseek-v4-pro': { input: 12, cacheRead: 1, output: 24 },
      'deepseek-v4-pro-0813': {
        peak: { input: 9, cacheRead: 0.9, output: 27 },
        offPeak: { input: 4.5, cacheRead: 0.45, output: 13.5 },
      },
      'deepseek-v4-flash-0731': {
        peak: { input: 3, cacheRead: 0.32, output: 9 },
        offPeak: { input: 1.5, cacheRead: 0.16, output: 4.5 },
      },
      'siliconflow/deepseek-v3.2': { input: 2, cacheRead: 2, output: 3 },
      'siliconflow/deepseek-v3.1-terminus': { input: 4, cacheRead: 4, output: 12 },
      'siliconflow/deepseek-r1-0528': { input: 4, cacheRead: 4, output: 16 },
      'siliconflow/deepseek-v3-0324': { input: 2, cacheRead: 2, output: 8 },
      'vanchin/deepseek-v3.2-think': { input: 2, cacheRead: 0.2, output: 3 },
      'vanchin/deepseek-v3.1-terminus': { input: 4, cacheRead: 1.6, output: 12 },
      'vanchin/deepseek-r1': { input: 4, cacheRead: 1.6, output: 16 },
      'vanchin/deepseek-v3': { input: 2, cacheRead: 0.8, output: 8 },
      'vanchin/deepseek-ocr': { input: 0.216, cacheRead: 0.216, output: 0.216 },
      'vanchin/deepseek-v4-pro': { input: 12, cacheRead: 1, output: 24 },
      'vanchin/deepseek-v4-pro-0813': { input: 9, cacheRead: 0.3, output: 27 },
      'vanchin/deepseek-v4.1-flash': { input: 2, cacheRead: 0.04, output: 8 },
      'vanchin/deepseek-v4.1-flash-1017': { input: 2, cacheRead: 0.04, output: 8 },
      'vanchin/deepseek-v4.1-flash-1214': { input: 2, cacheRead: 0.04, output: 8 },
      'kimi-k3.1-pro': { input: 13, cacheRead: 1.3, output: 68 },
      'kimi-k3.1-pro-prime': { input: 26, cacheRead: 1.3, output: 136 },
      'kimi-k3': { input: 20, cacheRead: 2, output: 100 },
      'kimi-k2.7-code': { input: 6.5, cacheRead: 1.3, cacheWrite: 8.125, output: 27 },
      'kimi-k2.6': { input: 6.5, cacheRead: 1.3, cacheWrite: 8.125, output: 27 },
      'kimi-k2.5': { input: 4, cacheRead: 0.8, cacheWrite: 5, output: 21 },
      'kimi/kimi-k3.1-pro-highspeed': { input: 26, cacheRead: 1.3, output: 136 },
      'kimi/kimi-k3.1-pro': { input: 13, cacheRead: 1.3, output: 68 },
      'kimi/kimi-k3': { input: 20, cacheRead: 2, output: 100 },
      'kimi/kimi-k2.7-code-highspeed': { input: 13, cacheRead: 2.6, output: 54 },
      'kimi/kimi-k2.7-code': { input: 6.5, cacheRead: 1.3, output: 27 },
      'kimi/kimi-k2.6': { input: 6.5, cacheRead: 1.1, output: 27 },
      'kimi/kimi-k2.5': { input: 4, cacheRead: 0.8, output: 21 },
      'glm-5.4': { input: 8, cacheRead: 2, output: 28 },
      'glm-5.3': { input: 8, cacheRead: 2, output: 28 },
      'glm-5.2': { input: 8, cacheRead: 2, output: 28 },
      'glm-5.2-fast-preview': { input: 16, cacheRead: 4, output: 56 },
      'glm-5.3-prime': { input: 16, cacheRead: 4, output: 56 },
      'glm-5.1': {
        tiers: [
          { upTo: 32000, input: 6, cacheRead: 1.2, output: 24 },
          { input: 8, cacheRead: 1.6, output: 28 },
        ],
      },
      'glm-5': {
        tiers: [
          { upTo: 32000, input: 4, cacheRead: 0.8, output: 18 },
          { input: 6, cacheRead: 1.2, output: 22 },
        ],
      },
      'ZHIPU/GLM-5.4': { input: 8, cacheRead: 2, output: 28 },
      'ZHIPU/GLM-5.3': { input: 8, cacheRead: 2, output: 28 },
      'ZHIPU/GLM-5.3-Flash': { input: 0.8, cacheRead: 0.23, output: 2.8 },
      'ZHIPU/GLM-5.3-FlashX': { input: 2, cacheRead: 0.57, output: 7 },
      'ZHIPU/GLM-5.2': { input: 8, cacheRead: 2, output: 28 },
      'ZHIPU/GLM-5.1': { input: 8, cacheRead: 2, output: 28 },
      'ZHIPU/GLM-5': { input: 6, cacheRead: 1.5, output: 22 },
      'MiniMax-M2.5': { input: 2.1, cacheRead: 0.42, cacheWrite: 2.625, output: 8.4 },
      'MiniMax/MiniMax-M4': { input: 5, cacheRead: 0.3, output: 20 },
      'MiniMax/MiniMax-M3.1-Flash': { input: 1, cacheRead: 0.1, output: 4 },
      'MiniMax/MiniMax-M3': { input: 4.2, cacheRead: 0.84, output: 16.8 },
      'MiniMax/MiniMax-M2.7': { input: 2.1, cacheRead: 0.42, cacheWrite: 2.625, output: 8.4 },
      'MiniMax/MiniMax-M2.5': { input: 2.1, cacheRead: 0.21, cacheWrite: 2.625, output: 8.4 },
      'MiniMax/MiniMax-M2.1': { input: 2.1, cacheRead: 0.21, cacheWrite: 2.625, output: 8.4 },
      'xiaomi/mimo-v2.6-pro-ultraspeed': { input: 30, cacheRead: 0.25, output: 60 },
      'xiaomi/mimo-v2.5-pro': {
        tiers: [
          { upTo: 256000, input: 7, cacheRead: 7, output: 21 },
          { input: 14, cacheRead: 14, output: 42 },
        ],
      },
      'stepfun/step-3.7-flash': { input: 1.35, cacheRead: 0.27, output: 8.1 },
      'stepfun/step-5': { input: 7, cacheRead: 0.7, output: 20 },
      'stepfun/step-5-preview': { input: 7, cacheRead: 0.35, output: 20 },
      'unisound/unisound-u2': { input: 1, cacheRead: 0.2, output: 2 },
      'antdigital/Ling-3.1-flash': { input: 2, cacheRead: 0.4, output: 6 },
      'antdigital/ling-3.2-air': { input: 2, cacheRead: 0.4, output: 6 },
      'Xing/Xing4.1-Preview': { input: 1.5, cacheRead: 0.03, output: 6 },
      'kimi/kimi-k2.8-preview': { input: 6.5, cacheRead: 1.7, output: 27 },
      'cmaas-glm-5.3': { input: 16, cacheRead: 4, output: 56 },
      'cmaas-qwen3.8-flash': { input: 3.2, cacheRead: 0.4, output: 10 },
    },
  },
]

/** Model ids retired by their first-party API; never auto-fallback to a current family price. */
export const RETIRED_MODELS = [
  'qwen-turbo-2024-11-01',
  'qwen-turbo-0919',
  'qwen2.5-0.5b-instruct',
  'qwen2.5-1.5b-instruct',
  'qwen2.5-math-1.5b-instruct',
  'qwen2-0.5b-instruct',
  'qwen2-1.5b-instruct',
  'qwen2-7b-instruct',
  'qwen2-57b-a14b-instruct',
  'qwen1.5-0.5b-chat',
  'qwen1.5-1.8b-chat',
  'qwen1.5-7b-chat',
  'qwen1.5-14b-chat',
  'qwen1.5-32b-chat',
  'qwen1.5-72b-chat',
  'qwen1.5-110b-chat',
  'qwen-1.8b-chat',
  'qwen-1.8b-longcontext-chat',
  'qwen-7b-chat',
  'qwen-14b-chat',
  'qwen-72b-chat',
  'qwen-max-1201',
  'qwen-max-0107',
  'qwen-max-longcontext',
]
