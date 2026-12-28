# dsh-conversation-cost 项目指南

本文件写给接手这个仓库的 AI 代理：插件怎么工作、改哪里、怎么验证、怎么发布。面向用户的功能介绍在 [README.md](../README.md)，那里只保留插件本身的功能与用法；**不要把工程、架构、发布、测试或 AI 指引写回 README**。

代码、测试与 `package.json` 是事实来源；本文件与它们不一致时应更新本文件。

## 项目是什么

- DeepSeek Harness（DSH）的 Web 插件 bundle，npm 包名 `dsh-conversation-cost`，MIT，当前版本 `1.1.0`。
- Host 端注册一个与具体价格无关的 `conversationCost` 会话投影：把提供方上报的 token 按「提供方 / 模型」、峰谷档（按该模型价目表携带的时段规则）和单次请求输入大小分组归并。
- Client 端在输入框下方统计行渲染「费用」胶囊，点击后弹出估算明细，并递归汇总当前会话下面的本地子代理会话。
- 纯 JavaScript，无运行时依赖、无构建步骤。包为 ESM（`"type": "module"`），`client.js` 是浏览器脚本、不是 ESM 文件。
- 这是插件源码仓库。除非用户明确要求，不要安装/启用/改动当前 DSH profile，也不要发布 npm。

## 文件地图

| 路径 | 作用 |
| --- | --- |
| `package.json` | 包清单：版本、脚本、`files` 白名单、`exports`、`dsh.bundle.patch`、`dsh.client` |
| `cordis.patch.yml` | 向 profile 插入 Host 行：`id: conversation-cost`、`name: dsh-conversation-cost`、`config: {}` |
| `index.js` | Host 入口：`inject = ['sessionProjections']`，`apply(ctx, config)` 注册投影 |
| `lib/catalog.mjs` | 内置多厂商价目表 `PRICE_BOOKS`、默认汇率 `USD_TO_CNY`、已下线模型排除表 `RETIRED_MODELS` |
| `lib/pricing.mjs` | 全部计价与归并逻辑：价目解析/覆盖、provider 与模型匹配、时段判定、事件折叠、视图聚合、状态/视图校验 |
| `client.js` | 浏览器模块：Locale 字典、样式、`CostPill`、子代理跟随、槽位注册 |
| `locale/*.json` | **仅插件列表的标题与简介**（8 种语言）；界面文案不在这里，在 `client.js` 顶部的字典里 |
| `tests/pricing.test.mjs` | 纯逻辑：DeepSeek/Qwen/OpenAI/Claude 价格、上下文分档、缓存价、各厂商时段、USD 折算、provider 区分、覆盖优先级、已下线模型、事件替换/重试、fork 归属、未计价、校验 |
| `tests/host-module.test.mjs` | Host 入口：注入名、投影注册、config 透传 |
| `tests/client-module.test.mjs` | `vm` 加载 `client.js`，核对注入列表、8 个 Locale 字典键、槽位注册选项 |
| `.github/workflows/checks.yml` | push `main` / PR：语法检查、测试、`npm pack --dry-run` |
| `.github/workflows/release.yml` | 推 `v*` 标签：校验标签与版本后通过 npm Trusted Publishing 发布 |
| `icon.svg`、`LICENSE`、`README.md` | 图标、MIT 协议、用户文档 |

`package.json` 的 `files` 只打包运行时所需文件（`index.js`、`client.js`、`lib/pricing.mjs`、`lib/catalog.mjs`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、`README.md`、`LICENSE`）。新增运行时文件必须同步 `files` 和必要的 `exports`。`.agents/`、`tests/`、`.github/` 不进 npm 包。

## 开发约定

- 风格跟随现有代码：2 空格缩进、单引号、无分号、LF；注释与用户文档用中文，价目表注释与变量名可用英文。不要引入构建工具、TypeScript 或新依赖。
- `client.js` 不能用 JSX / `import` / `export`。它通过 `window.__ModuleLoader__.load({ id, factory(require) { ... } })` 注册，`id` 必须等于包名。`factory` 只可 `require('react')` 与 `require('react-dom')`（测试里的假 require 只认这两个），用 `React.createElement`（代码里别名 `h`）。
- `client.js` 的模块载入阶段不能访问 DOM / `document`；浏览器资源放在组件渲染或 `apply` 里，并保证卸载时清理。
- 界面文字一律走 `t('key')` / `NS = 'conversationCost'`，不要在组件里写死语言字符串；中、英、日、德、法、西、俄、葡 8 个字典必须键集合一致。
- Host 端只读会话事件、注册投影；不发起模型请求，不写会话日志，不新增自定义 RPC，也不联网抓价。
- 价目数据统一放 `lib/catalog.mjs`，匹配/计价逻辑放 `lib/pricing.mjs`；不要为了加一个模型去改事件折叠或 Client。
- 用户文档（README）的文案风格参考 `dmscode/dsh-peak-valley`：中文短句、直白、小标题、表格和少量加粗；只写用户看得见的功能、规则、配置与限制，不写内部事件名、投影/插槽名、测试和发布流程。

## Host：`conversationCost` 投影

`index.js`：

```js
export const inject = ['sessionProjections']
export async function apply(ctx, config) {
  const definition = createCostProjection(config)
  await ctx.sessionProjections.register(definition)
}
```

`createCostProjection(config)` 返回的定义：

- `key: 'conversationCost'`；`stateVersion: 2`；`wire.view` 的 `version: 1`、`currency: 'CNY'`。
- `stateSchema: { parse }`、`wire.viewSchema: { parse }`：注册表只调用 `.parse()`，不是 zod，也不返回校验结果（无效时抛错）。
- `init(_header, inheritedEventCount)`、`apply(state, event)`、`wire: { view(state), summary: false }`。
- `wire.summary: false` 被 host 测试锁定，改它前先确认契约。
- 价格表与节假日集合在 `createCostProjection` 创建时解析一次（插件激活时）。投影 state 里**不存价格**；`wire.view` 每次用当前价目表算钱，所以改价目表不需要迁移已持久化的 state。
- `apply` 在折叠事件时用当前价目表查该路由的时段规则（见下）；价目变化仅在重新激活插件后生效。

### state 结构（v2）

```js
{
  inherited: 12,              // init 收到的 inheritedEventCount，非负整数
  route: { provider, model } | null,   // 最近一次 request/header 或 request/context 的路由
  lastAll: sample | null,     // 整段日志里最后一次结算
  lastOwn: sample | null,     // 自有用量后缀里最后一次结算
  all: { routes: { [provider + '\u0000' + model]: routeEntry } },
  own: { routes: { /* 同形状 */ } },
}
// routeEntry = { provider, model, schedule, peak: Buckets[BIN_COUNT], offPeak: Buckets[BIN_COUNT] }
// Buckets = { input, cacheRead, cacheWrite, output }
// sample = { turn, step, provider, model, schedule, peak: boolean, bin, buckets }
```

- `PROMPT_BIN_EDGES = [32000, 64000, 100000, 128000, 198000, 199999, 200000, 256000, 272000, 512000, 1000000, 1048576, 2000000]`，`BIN_COUNT = PROMPT_BIN_EDGES.length + 1 = 14`。第 0 桶是 `[0, 32000]`，第 i 桶是 `(edge[i-1], edge[i]]`，最后一桶是 `> 2,000,000`。`199999` 用于 xAI Grok 的「prompt ≥ 200,000 整单按长价」语义，其余厂商的 `≤200000` 用 `200000` 边界。
- `sample.bin` 按该次用量结算的 **prompt 总 token = 未缓存输入 + 缓存读取 + 缓存写入** 判定（输出不参与分档）。Qwen 按输入 token 阶梯、OpenAI/Anthropic 的 `≤N` 阈值都是这个语义。
- 所有内置价目的有限 `upTo` 阈值必须等于 `PROMPT_BIN_EDGES` 中的某个值；否则 `validateBands` 抛错、`resolvePrices` 警告并跳过该条目。新增分档阈值时先加进 `PROMPT_BIN_EDGES`，再改价目表，并同步校验测试。
- `all` 是完整日志的用量；`own` 只保留自有事件。`init` 第二个参数是 fork 继承的事件数；当 `event.seq` 不是有限数字或 `event.seq >= state.inherited` 时，该事件才同时计入 `own`。
- 改 state 形状要同步提高 `STATE_VERSION`、更新 `validateState`、`initialState`、归并逻辑和测试。当前没有写迁移逻辑：`stateVersion` 变化后旧 checkpoint 会被 `sessionData` 跳过，DSH 从 `init` 重放整段日志得到新 state。
- 改 view 形状要同步提高 `VIEW_VERSION`、更新 `validateView`、`client.js` 的聚合/渲染和测试；这次 state 从 1 升到 2、view 形状未变，`VIEW_VERSION` 仍为 1。

### 事件折叠（`applyEvent`）

| 事件 | 用途 |
| --- | --- |
| `request/header` | 路由取 `data.header.config.provider/model`；`config` 缺失则忽略 |
| `request/context` | 路由取 `data.provider/model` |
| `assistant/attempt` | usage 取 `data.stream` 中最后一条 `record.type === 'chunk' && record.chunk.type === 'usage'` 的 `chunk.usage`；路由用当前 `state.route`，没有则 `{ provider: '', model: '' }` |
| `assistant/message` | usage 优先取 `data.usage`（对象时），否则同样取 `data.stream` 里最后一条 usage chunk；路由优先取 `data.message.source`（仅 `kind === 'model'`，取 `source.provider/model`），否则回退 `state.route` |
| `llm/retry-started` | `data.turn` / `data.step` 命中 `lastAll`/`lastOwn` 时清空对应槽位，下一次结算会重新加而不是替换 |

- usage 字段：`inputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`outputTokens`；非有限或负数按 0，缺字段按 0。DSH 的 `inputTokens` 是**未缓存输入**，与 `cacheReadTokens`/`cacheWriteTokens` 互斥，不要相加成 prompt 后再重复计费；但 `bin` 判定用三者之和。
- `turn` 与 `step` 必须是安全非负整数，否则忽略该事件。没有 usage 的事件不改变 state。
- 折 sample 时通过当前价目表查 `schedule = lookupPrice(table, model, provider)?.schedule ?? 'deepseek'`，再按该时段规则判定 `sample.peak`。
- 同 `turn + step` 的更晚结算**替换**早先的 attempt：`sameSample` 完全相同则跳过；否则从原路由/时段减去旧 buckets（逐项 `Math.max(0, ...)`），再加新 buckets。这就避免了流式 attempt 与最终 message 重复计费。
- `llm/retry-started` 清空槽位后，新的 attempt / message 会相加。该语义对齐 token-meter 的 usage 替换规则，改之前先看 `tests/pricing.test.mjs` 中替换与重试的用例。
- 峰谷按 `event.time`（结算事件时间）判定，是近似值；DeepSeek/百炼按请求时刻或响应结束时刻计费，跨边界可能有差异。

### 时段规则（schedule）

- `deepseek`：北京时间周一至周五 9:00–12:00、14:00–18:00 高峰；周末与节假日的生效时刻见下。DeepSeek 官方和百炼转售的 DeepSeek 模型用这个规则。
- `ernie`：北京时间每天 08:00–22:00 高峰，22:00–次日 08:00 空闲（百度 ERNIE-5.5-Flash/Preview）。不区周末/节假日。
- `siliconflow`：北京时间每天 02:00–08:00 空闲，其余高峰（硅基流动官网 DeepSeek-V4.1-Flash/V4-Flash）。不区周末/节假日。
- `flat`：永远不算高峰（仅保留给将来显式使用）。未识别的未计价模型和绝大部分平价的全球厂商书默认用 `deepseek` 规则做内部归并；价格两档相同，且 `isTimePriced` 会让这些路由的金额不计入 view 的 `peakCost`/`offPeakCost`，所以不影响总价与展示。
- `isPeakTime(time, holidays)` 仍是 DeepSeek 规则（导出被测试使用）；`schedulePeakTime` 按 schedule 分派。改时段规则要同步 `tests/pricing.test.mjs` 的 deepseek/ernie/siliconflow 用例和 AGENTS/README。

### 峰谷与节假日（DeepSeek 规则）

- 固定按北京时间（`time + 8h` 后读 UTC 字段），不依赖系统时区。
- 高峰小时：`[9, 12)` 与 `[14, 18)`；其余小时空闲。
- 两个生效时刻（北京时间）：
  - `WEEKEND_VALLEY_FROM_SEC` = 2026-08-23 00:00：**从这时起**周六/周日判为空闲；更早的事件即使周末，只看小时窗口。
  - `HOLIDAY_VALLEY_FROM_SEC` = 2026-09-19 00:00：**从这时起**才检查节假日；更早的事件即使日期在节假日清单里，也只看小时窗口。
- `DEFAULT_HOLIDAYS` 是 2026 年中国法定节假日（33 天）。`resolveHolidays(config)` 把 `config.holidays` 中匹配 `/^\d{4}-\d{2}-\d{2}$/` 的字符串追加进去；其它值静默忽略。不处理国务院调休补班日。
- 百炼 DeepSeek 自 2026-12-18 00:00 起对齐原厂时段；更早历史时段（如 22:00–08:00）没有按事件时间回放，统一按当前规则估算。改动官方时段或节假日清单时要同步 README、AGENTS 与测试。

### 价目目录（`lib/catalog.mjs`）

`PRICE_BOOKS` 是数组，每个 book：

```js
{
  id: 'openai',
  providers: ['openai'],      // provider 线索，按分段匹配，如 deepseek 可命中 deepseek-account
  currency: 'USD',            // 'CNY' 或 'USD'；USD 按 USD_TO_CNY / config.usdToCny 折算
  global: true,               // true=厂商官方默认价；false=仅在 provider 命中时才用的平台价（如 bailian）
  schedule: 'deepseek',       // 可选，book 默认时段；默认 'deepseek'
  models: {
    'gpt-5.4': {
      tiers: [
        { upTo: 272000, input: 2.5, cacheRead: 0.25, output: 15 },
        { input: 5, cacheRead: 0.5, output: 22.5 },   // 最后一档省略 upTo = 无上限
      ],
    },
    'gpt-6.3-astra': { input: 8, cacheRead: 0.4, cacheWrite: 10, output: 40 },
    'deepseek-flash': {
      peak: { input: 2, cacheRead: 0.04, output: 8 },
      offPeak: { input: 1, cacheRead: 0.02, output: 4 },
    },
  },
  aliases: { 'gpt-5.6': 'gpt-5.6-sol' },  // 语义别名；日期快照靠通用后缀规则
}
```

- 内置书的 `global`：`deepseek`、`qwen`、`zhipu`、`moonshot`、`minimax`、`stepfun`、`volcengine`、`baidu`、`tencent`、`mimo`、`siliconflow`、`openai`、`anthropic`、`google`、`xai`、`mistral`；`bailian` 是 `global: false` 的转售书（`providers: ['bailian','dashscope','aliyun','alibaba','modelstudio','model-studio']`）。
- `models` 键和 `aliases` 的 from/to 都用规范化后的模型 id（小写、`.`/`_`→`-`、压缩重复 `-`）。写价目时可以保留原始大小写/点号，resolve 时会规范化。
- 一个 tier 必须有 `input` 和 `output`；`cacheRead`/`cacheWrite` 省略时等于该 tier 的 `input`（所以「无缓存折扣/无写入费」可以不写）。tier 的 `upTo` 必须递增且在 `PROMPT_BIN_EDGES` 中；最后一档必须无 `upTo`（Infinity）。
- 支持 `peak`/`offPeak` 与 `tiers` 组合（需在 peak/offPeak 各自里写 `tiers`）。`schedule` 可写在 book 或单个 model 条目上，覆盖 book 默认。
- `lib/catalog.mjs` 顶部注释说明了数据来源日期（2026-12-28）、只收原价（不含限时折扣/Batch/Flex/缓存存储/按次费）以及不含非文本模态。**更新价目时同步改采集日期、README 代表价表和来源链接。**
- `RETIRED_MODELS` 是已知下线/停用的精确模型 id（目前 24 个旧 Qwen）。`lookupPrice` 对它们直接返回 `undefined`，防止日期后缀回落到同族现价。新增已下线型号时加入此表并补测试。

#### 模型匹配与 lookup

`lookupPrice(table, model, provider = '')` 的候选序列：

1. 规范化完整 id。
2. 去掉开头的 `vendor/` 段，逐段尝试（例如 `ZHIPU/GLM-5.4` → `glm-5.4`，`siliconflow/deepseek-v3.2` → `deepseek-v3.2`，`openrouter/openai/gpt-5.4` → 逐段）。
3. 对每个候选去掉尾部日期快照后缀并继续尝试：`-YYYY-MM-DD`、`-YYYYMMDD`、`-MMDD`（4 位数字）。因此 `deepseek-v4.1-flash-1214`、`qwen3.7-max-2026-05-17`、`gpt-5.4-2026-03-05`、`claude-haiku-4-5-20251001` 会命中同族/同年款价格。
4. 再尝试去掉前缀 `cmaas-`、`vanchin-`、`siliconflow-` 的候选。
5. 对每个候选按优先级解析：**自定义 `providerPrices`（该 provider 命中）→ 全局自定义 `prices` → 该 provider 的非全局内置书（models 与其 aliases）→ 全局内置表（含全局 aliases）**。alias 目标递归解析（深度 ≤8，防环）。
6. 未命中返回 `undefined`（未计价）。**不要添加会误伤其它型号的宽泛 alias；所有价格都在 resolved 表里折算成 CNY。**

`providerMatches(provider, hint)` 把 provider 值规范成小写、非字母数字变 `-` 后按整段/前后缀匹配（`deepseek-account` 命中 `deepseek`，`my-bailian` 命中 `bailian`）。`bailian` 等非全局书、以及自定义 provider 覆盖都用这个规则。

#### 自定义覆盖语义（`resolvePrices(config)`）

- 先不依赖 `config` 解析所有内置书；然后应用 `config.prices`（模型级）与 `config.providerPrices`（`provider → model` 级）。
- `config.prices` 的 base：优先全局表/别名，其次任意非全局书里的同名条目（这样对 `deepseek-v4-pro-0813` 这类只在 bailian 书里的型号只改部分字段也能继承内置值）。`config.providerPrices` 的 base 用 `lookupPrice(table, model, provider)`。
- **平铺字段覆盖**（`input`/`output`/`cacheRead`/`cacheWrite`）：保留 base 的所有上下文分档阈值，逐档替换写出的字段；base 档里没写的字段继续沿用该档的值。无 base 时创建单个无上限档位，两个时段同价。
- **`peak`/`offPeak` 覆盖**：也在 base 的上下文分档上逐档替换。已有的 base 档侧未写时沿用 base 对应侧；**新模型**只写一个时段时，缺的时段按另一侧 2 倍 / 0.5 倍推算（旧行为兼容）。新模型至少要在某一侧给齐 `input` 和 `output`。
- `currency` 可写 `'USD'`（默认 `'CNY'`）；按 `usdToCny` 折算。`usdToCny` 必须是正数，否则警告并使用 `USD_TO_CNY = 7.1`。
- 无效的价格条目/不支持的 currency/自定义 `tiers` 会 `console.warn('[conversation-cost] ...')` 并跳过。自定义 `tiers` 当前不支持（README 不再宣传自定义分档）。
- 解析后的价格对象形状：

```js
{
  schedule: 'deepseek',
  peak: [{ upTo: Infinity, input, cacheRead, cacheWrite, output }],   // 已是 CNY
  offPeak: [ ... ],
  peakByBin: [band, ...],      // 长度 BIN_COUNT，内部预计算，每个 bin 用哪个档
  offPeakByBin: [ ... ],
}
```

`table` 是 `Map`（key 为规范化模型 id，value 为上面的价格），额外带 `aliases`、`customGlobal`、`customProviders`、`providerBooks`。`lookupPrice(table, model, provider)` 是唯一对外查价入口。

### 计价与 view

- 单位：人民币 / 百万 tokens（resolved 价格已折算为 CNY）。每个桶 × 对应档位单价的金额 = `tokens * 单价 / 1_000_000`。
- `aggregateCost(agg, table)` 对每条路由分别累加各 bin、各时段；`peakCost`/`offPeakCost` 只统计 `peakByBin` 与 `offPeakByBin` 单价确有差异的分时计价路由（`isTimePriced`），平价模型的金额不进这两项（仍计入 `cost.total`）。`models` 按 `tokens.total` 降序，再按 provider、model 排序。
- `computeView(state, table)` 返回（`VIEW_VERSION = 1` 未变）：

```js
{
  version: 1,
  currency: 'CNY',
  total: Part,   // state.all：完整日志
  own: Part,     // state.own：自有用量
}
// Part = {
//   cost: { input, cacheRead, cacheWrite, output, total },
//   tokens: { input, cacheRead, cacheWrite, output, total },
//   peakCost, offPeakCost, unpricedTokens,
//   unpricedModels: string[],   // "provider/model"，排序
//   models: [{ provider, model, priced, cost, tokens: { ...四个桶, total } }],
// }
```

- 未计价路由：不计金额，token 照常计入 `tokens` 且累加到 `unpricedTokens`，`unpricedModels` 收集非空的 `provider/model`，`models` 项 `priced: false`。
- 只有 Host 做金额聚合；Client 只负责把各个 `Part` 相加。改价格/匹配不要改 Client 聚合。

## Client：`conversationCost` 胶囊

### 模块与注册

- 注册 id：`dsh-conversation-cost`；`inject: ['slots', 'locale', 'remote', 'remote.session']`。
- `apply(ctx)` 里：
  - `ctx.effect(() => ctx.locale.register('conversationCost', { zh, en, ja, de, fr, es, ru, pt }), ...)`；
  - `ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({ name: 'conversation.composer.dock', id: 'conversation-cost', order: 2, locale: 'conversationCost' }, View))`。
- 槽位是输入框下方的统计行（`data-composer-stat` 样式的位置），`order: 2` 让胶囊排在 token 用量与缓存命中之后。`View` 把 `ctx` 传给 `CostPill` 的 props。
- `locale/zh.json` 等只给插件列表提供标题与描述；与 `client.js` 内的字典是两套东西。新增或改动界面文案时，8 个字典都要补；测试会核对所有字典的键与 zh 一致、源码里所有字面量 `t('...')` 键都在。条件出现的键（`pill.title`、`pill.titleIncomplete`、`dialog.loading`、`dialog.inherited`）被测试单独列出，改键名时同步 `tests/client-module.test.mjs`。
- 当前 `dialog.note1` 介绍 DeepSeek 峰谷与其他厂商按各自价目表；`dialog.note2` 说明上下文分档、USD 固定汇率、不含缓存存储/Batch/限时优惠/按次费用与配置入口。改文案时重新翻译 8 份。

### `CostPill` 数据流

1. `useProjection('conversationCost')` 取当前会话的 view（`total` / `own`）；`useProjection('subagentCatalog')` 取当前会话的子代理清单。
2. `useDescendantCosts(ctx, sessionId, rootCatalog)` 递归跟随本地子代理，返回节点数组；每个节点有 `id`、`status`（`loading` / `ready` / `error`）、`cost`、`catalog`、`loaded`、`costLoaded`。
3. 汇总：`rootView.total` + 每个可用子节点的 `cost.own`（**不是 `total`**，避免 fork 继承历史重复计费）。`mergeParts` 合并 cost、tokens、峰谷金额、未计价集合与 `models`。
4. 显示条件：
   - `rootView` 不存在或没有 `total` → `null`；`merged.tokens.total <= 0` → `null`。
   - `pricedTokens = max(0, total tokens - unpricedTokens)`；`pricedTokens <= 0 && unpricedTokens > 0` 时标签显示「未计价」，否则 `≈¥金额`。
   - `incomplete` = 有未计价 token，或有 `unavailable`、`external`、`loading` 节点/会话；为真时胶囊尾部渲染 `*`，`aria-label` / `title` 用 `pill.titleIncomplete`。
   - `unavailableCount`：`status === 'error'` 或（非 loading 且 `costLoaded` 为假）的节点；`loadingCount`：`status === 'loading'`；`externalCount`：根 catalog 与所有子节点 catalog 中 `mode === 'external'` 的条目数。
5. 继承金额：`inheritedCost = max(0, rootView.total.cost.total - Number(rootView.own?.cost.total))`（两个值都有限时）；`subagentCost` = 每个可用子节点 `cost.own.cost.total` 之和。
6. 弹层用 `ReactDOM.createPortal(..., document.body)` 渲染 `div.dsh-cost-panel[role=dialog][aria-label]`。打开时聚焦面板，点击面板/锚点之外或按 `Escape` 关闭（Escape 把焦点还给胶囊），`sessionId` 变化关闭。明细行按 README 的条目条件渲染：没有子代理、没有继承金额且没有外部子代理时，不显示「当前会话」这一行；`cacheWrite` 只在 token > 0 时显示；峰谷两行只在 `merged.peakCost + merged.offPeakCost > 0`（存在分时计价用量）时显示；未计价行只在 `unpricedTokens > 0` 时显示；警告顺序为 unavailable → external → loading；随后是按模型列表和两条固定说明。
7. `formatAmount`：非有限/负数返回 `—`；0 固定 2 位；胶囊金额（`pill = true`）`< 0.0001` 用 6 位、`< 1` 用 4 位、其余 2 位；明细金额用 `max(2, min(8, 2 - floor(log10(n))))` 位。胶囊（未计价时显示「未计价」）和弹层标题都带 `≈`；`formatTokens` 四舍五入并本地化千分位。

### 子代理跟随（`useDescendantCosts`）

- 只跟随本地会话：跳过 `mode === 'external'`、空 id、根会话 id；每个 id 只建一次节点；从每个节点的 `subagentCatalog` 递归发现子节点。
- 对每个子节点：`ctx.remote.session.observeProjections({ sessionId: id }, signal)` 得到异步流；收到 `frame.type === 'ready'` 后调用 `ctx.remote.session.projections({ sessionId: id }, signal)` 取基线，把 `result.value.values` 里的 `conversationCost` / `subagentCatalog` 灌入节点；随后消费 `frame.type === 'projection'` 的 `changes`（`change.key` + `change.val`）。只看这两个投影键。
- 基线 `result.ok` 但取不到 values 时，会重连并计数；连续 3 次缺失视为错误并停止该节点。其它错误按指数退避重连（`2s * 2^failures`，上限 30s），期间保留已有数据；成功收到变更会清零失败计数。
- `ready` 但还没有 `conversationCost` 的节点会被计为 unavailable，仍可提供 catalog；全部清理由 effect cleanup 中的 `disposed`、`AbortController.abort()` 完成。
- 不要改成在 Client 端直接扫描其它会话或调用未声明的 Remote；现有跟随、重连、外部提示都建立在这两个已有投影上。

### 样式

- `STYLE` 字符串在组件里作为 `<style>` 渲染（卸载即移除），弹层是 body portal。
- 用 CSS anchor positioning 把弹层贴在胶囊上方：`anchor-name` 走内联自定义属性 `--dsh-cost-<random>`，`position-anchor`、`anchor(top/left/bottom)`、`@position-try` 提供窗口/下方/贴边回退。改布局时保留这些回退，不要退回固定坐标。
- 颜色、圆角、阴影、字号全部用宿主的 `--dsw-*` / `--dsh-*` 变量（`--dsw-alias-label-*`、`--dsw-specific-menu`、`--dsw-radius-*`、`--dsw-elevation-prominent` 等），不写死色值；沿用现有 `dsh-cost-*` 类名和 `data-composer-stat="conversation-cost"` 锚点。视觉改动需在真实 Web GUI 里核对，测试不渲染 DOM。

## 配置、安装与重载

- 用户的配置写在当前 profile 的 `cordis.patch.yml` patch 层，按 Host 行的 `id: conversation-cost` 覆盖 `config`：只认 `prices`、`providerPrices`、`usdToCny`、`holidays`（README 有示例）。
- `index.js` 在插件激活时把 config 交给 `createCostProjection`；价目表不会热更新。改完 profile 配置需要重载插件（关闭/再启用）或重启 DSH，再刷新页面（或等投影更新）。
- 本地调试：通过 DSH 的 **Plugins → Add plugin** 选本目录，或让用户用 `plugin_manager action=install_bundle target=<本仓库绝对路径>`（`install_bundle` 是模型工具不是 shell 命令；`npm i` 不会登记 bundle）。改 `client.js` 后刷新 Web GUI 页面，必要时重启 DSH；替换同版本已安装包后可能需要重启才能加载新的客户端模块。**这些操作会改当前 profile，仅在用户要求时做。**
- `package.json` 的 `dsh.client`：`platform: 'web'`、`immediately: true`、`inject` 声明客户端依赖；`dsh.bundle.patch` 指向 `cordis.patch.yml`。不要改成别的平台或删掉 inject。
- 插件只在 Web GUI 生效（桌面端内嵌的 Web 前端同样适用）；当前没有设置页，所有调整走配置。

## 验证

无依赖、无构建步骤，不需要 `npm install`。在仓库根目录：

```bash
npm run check        # node --check index.js client.js lib/pricing.mjs lib/catalog.mjs
npm test             # node --test，自动发现 tests/*.test.mjs
npm pack --dry-run   # 预览 npm 包内容，核对 files 白名单
```

- `tests/pricing.test.mjs` 用 `run(events, inherited, config)` 帮助函数折叠事件并同时校验 state / view；新计价、分档、时段、provider 匹配或事件语义先在这里补用例。`USD_TO_CNY` 从 `lib/catalog.mjs` 导入。
- `tests/host-module.test.mjs` mock `ctx.sessionProjections.register`；`tests/client-module.test.mjs` 用 `vm.runInNewContext` 加载源码（全局只有 `window`），用假 React / ReactDOM 调用 `apply`，**不会渲染组件、不测 DOM/CSS/远程流**。
- 改了 UI 或交互要在真实 DSH Web GUI 里重新加载并手动核对；报告验证范围，不要声称单测覆盖了渲染。CI 的 Node 是 24；`npm test` 是不带路径的 `node --test`（Node 24 的测试发现方式要求这样，原来传目录的写法已改掉，不要改回去）。
- 价目表中的 `upTo` 阈值改动必须同步 `PROMPT_BIN_EDGES`；跑 `npm test` 时会校验内置表可解析（无效条目只警告并跳过，不会让测试失败——新增价目后建议在测试里补一条 lookup 断言）。改 client 默认文案后跑 client 测试核对 8 语言键集合。
- 历史/已下线型号：`RETIRED_MODELS` 里的精确 id 必须保持 `lookupPrice === undefined`，不要为了覆盖旧日志把它们加进价目或 alias。

## 发布

GitHub 仓库 `ByteRK/dsh-conversation-cost`，npm 包 `dsh-conversation-cost`（1.0.0 已存在；当前源码版本 1.1.0，尚未发布）。

- **校验工作流** `.github/workflows/checks.yml`：push 到 `main` 或 PR 时在 Node 24 上跑 `npm run check`、`npm test`、`npm pack --dry-run`；同 ref 并发会取消旧运行。
- **发布工作流** `.github/workflows/release.yml`：推 `v*` 标签触发；Node 24 上跑检查与测试，然后校验 `v${package.json.version}` 与标签名完全一致，再 `npm publish`。使用 npm Trusted Publishing（OIDC，`permissions.id-token: write`），不依赖长期 token；npm 包必须已经存在，且包设置里的 Trusted Publisher 必须指向本仓库的 `release.yml`。
- 发布工作流的 `actions/setup-node` **不要设置 `registry-url`**：它会生成带 `_authToken=${NODE_AUTH_TOKEN}` 的 `.npmrc`，让 npm 走 token 认证而跳过 OIDC 交换，表现为 `npm publish` 返回 `404 Not Found - PUT`。当前用 `npm publish --registry https://registry.npmjs.org` 直接走 OIDC。
- 首次发布（包尚不存在时，OIDC 还不能用；当前包已存在，仅作记录）：
  1. `npm login`；`npm test`；`npm publish --access public`
  2. 在 npmjs.com 的 `dsh-conversation-cost` → **Settings → Trusted publishing** 添加 GitHub Actions：Organization or user `ByteRK`、Repository `dsh-conversation-cost`、Workflow filename `release.yml`、Environment 留空。
  3. 之后改版本并推标签：`npm version patch`（或 `minor` / `major`），`git push --follow-tags`。标签工作流校验版本后发布。
- 如果不用 Trusted Publishing：在 npm 生成 Automation / Granular token，保存为 GitHub Secret（例如 `NPM_TOKEN`），并在 `release.yml` 的发布步骤加 `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`。细节见 [npm Trusted publishing](https://docs.npmjs.com/trusted-publishers)。
- 不要手改 npm 上的版本状态，也不要在未得到用户要求时运行 `npm publish`。

## 改动时的检查清单

- 改计价规则 / 价目表 / 时段 / 节假日 / 用量归并：更新 `lib/catalog.mjs` 或 `lib/pricing.mjs`、`tests/pricing.test.mjs`，并同步 README 的「计价规则」「价目来源」与 AGENTS 的对应说明。
- 新增上下文分档阈值：先加 `PROMPT_BIN_EDGES`，再改价目；验证 bin 边界测试与 bin 数量/state 校验。
- 新增 provider/平台或转售书：更新 `PRICE_BOOKS`（全局/非全局、providers 线索、currency、schedule、aliases），补 provider 区分测试与 README 覆盖列表。
- 更新官方价目：保持「只收原价、采集日期写清」的口径；同步 README 代表价表与来源链接；不要引入运行时联网抓价。
- 改显示、文案、交互：同步 8 个内嵌字典（必要时更新 `locale/*.json` 元数据）、README 的「显示」、`client-module.test.mjs` 的预期；保留 `t()` 键检查。
- 改配置能力：更新 `resolvePrices` / `resolveOverride` / README「配置」和本文件的配置语义。
- 改 state / view 形状：同步 `STATE_VERSION` / `VIEW_VERSION`、两端校验、Client 聚合、测试，并评估旧持久化 state 的兼容或迁移。
- 改文件布局或运行时资源：同步 `package.json` 的 `files` / `exports`、本文件文件地图；跑 `npm pack --dry-run`。
- 提交前至少跑 `npm run check`、`npm test`、`npm pack --dry-run`；改 UI 另做真实页面核对。本文件只收工程信息，README 只收功能文案，两者不要混。
