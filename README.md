# dsh-conversation-cost · 对话费用

![MIT](https://img.shields.io/badge/license-MIT-blue.svg)

在 DeepSeek Harness 消息输入框下方的统计行里加一个「费用」胶囊，排在 token 用量和缓存命中之后：**按提供方上报的 token 与内置的多厂商价目表，估算当前对话的费用**，当前会话下的子代理会话一并计入。

已内置 DeepSeek、通义千问（阿里云百炼）、智谱 GLM、月之暗面 Kimi、MiniMax、阶跃星辰 StepFun、火山方舟 Doubao、百度 ERNIE、腾讯混元、小米 MiMo、硅基流动，以及 OpenAI、Anthropic Claude、Google Gemini、xAI Grok、Mistral 等厂商当前主流文本模型的公开价目；同一模型在不同平台（例如 DeepSeek 官方与阿里云百炼）价格不同时，会按会话的提供方分别计价。

## 显示

胶囊长这样：`费用 ≈¥0.0123`。`≈` 表示这是估算值，实际扣费以提供方账单为准。

- 胶囊金额按量级决定小数位：不足 1 分显示 6 位，1 元以下 4 位，其余 2 位。
- 整棵会话树还没有任何 token 用量时不显示；新对话刚打开时通常看不到它。
- 有未计价的用量，或有子代理会话正在加载、读取失败、属于外部子代理时，胶囊末尾带一个 `*`；悬停或读屏提示会说明部分用量未计入。
- 界面文案提供中文、英文、日文、德文、法文、西班牙文、俄文、葡萄牙文 8 种语言。

点开胶囊，明细里是：

- 当前会话、子代理会话各自的费用；有 fork 继承历史时，还会列出「其中继承自父会话」的金额
- 未缓存输入、缓存读取、缓存写入（有上报时）、输出各自的 token 数与金额
- 其中高峰时段、空闲时段的金额（仅统计按分时价计费的模型）
- 未计价 token 数，以及涉及的模型
- 按模型（提供方 / 模型）拆分的 token 数与金额
- 子代理加载中、不可用、外部未计入的数量提示

再次点击胶囊、点击别处或按 Esc 关闭；切换会话时自动收起。

## 计价规则

内置价目采集自各厂商官方定价页（采集时间 2026-12-28），按**原价**录入，单位在各厂商原始币种下为「每百万 tokens」。美元价目会按固定汇率折算成人民币后汇总显示：

| 平台 / 厂商 | 代表模型 | 价格（输入 / 输出） | 说明 |
| --- | --- | --- | --- |
| DeepSeek 官方 | `deepseek-flash` | 高峰 2 / 8，空闲 1 / 4（元） | 北京时间峰谷价 |
| DeepSeek 官方 | `deepseek-v4-pro` | 高峰 9 / 27，空闲 4.5 / 13.5（元） | 北京时间峰谷价 |
| 阿里云百炼 | `qwen4-max` | 10 / 30（元） | ≤1M 单档；Qwen 系列部分型号按输入长度分档 |
| 阿里云百炼 | `qwen3.8-max` | 12 / 36（元） |  |
| 阿里云百炼 | `qwen3.8-flash` | 0.8 / 2.7（元） |  |
| 百炼转售 | `deepseek-v4.1-flash` | 忙时 2 / 8，闲时 1 / 4（元） | 与 DeepSeek 官方价一致 |
| 百炼转售 | `deepseek-v4-pro` | 12 / 24（元） | 固定价，与 DeepSeek 官方同名模型不同价 |
| 百炼转售 | `glm-5.4` | 8 / 28（元） |  |
| 百炼转售 | `kimi-k3.1-pro` | 13 / 68（元） | 缓存写入 5 分钟按输入价、1 小时按 2 倍 |
| 百炼转售 | `MiniMax/MiniMax-M4` | 5 / 20（元） |  |
| 百炼转售 | `stepfun/step-5` | 7 / 20（元） |  |
| 智谱 GLM | `glm-5.4` | 8 / 28（元） |  |
| Kimi | `kimi-k3.1-pro` | 13 / 68（元） | 缓存写入按 5 分钟默认价估算 |
| MiniMax | `MiniMax-M4` | 5 / 20（元） |  |
| 阶跃星辰 | `step-5` | 7 / 20（元） |  |
| 火山方舟 | `Doubao-Seed-2.1-pro` | 6 / 30（元） | 2.0 系列按上下文长度分档 |
| 百度千帆 | `ERNIE-5.5-Flash` | 高峰 2 / 4，空闲 1 / 2（元） | 北京时间 08:00–22:00 为高峰（空闲为活动价） |
| 腾讯混元 | `hy4-flash` | 0.5 / 2（元） |  |
| 小米 MiMo | `mimo-v2.6-pro-ultraspeed` | 30 / 60（元） |  |
| 硅基流动 | `deepseek-ai/DeepSeek-V4-Pro` | 12 / 24（元） | V4.1-Flash 在 02:00–08:00 半价 |
| OpenAI | `gpt-6.3-astra` | 短上下文 $8 / $40，长上下文 $16 / $60 | 输入超过 272K 整次请求按长价 |
| OpenAI | `gpt-5.4` | 短上下文 $2.50 / $15，长上下文 $5 / $22.50 | 输入超过 272K 整次请求按长价 |
| Anthropic | `claude-opus-5-6` | $4 / $20 | 5 分钟缓存写入 $5 |
| Anthropic | `claude-sonnet-5-6` | $2 / $10 | 5 分钟缓存写入 $2.50 |
| Anthropic | `claude-haiku-5-5` | 输入 ≤100K：$0.10 / $0.50；超过 100K：$0.50 / $2.50 | 按单次请求输入长度分档 |
| Google Gemini | `gemini-4-carbon` | $4 / $20 | 隐式缓存读取 $0.20 |
| Google Gemini | `gemini-3.1-pro-preview` | 输入 ≤200K：$2 / $12；>200K：$4 / $18 | 超过 200K 按长价 |
| Google Gemini | `gemini-3.8-flash` | $1.50 / $7.50 | 2026-12-31 前促销价为 $0.75 / $3.75 |
| xAI Grok | `grok-4.7` | 输入 <200K：$2 / $6；≥200K：$4 / $12 | 缓存读取 $0.50 / $1.00 |
| Mistral | `mistral-large-latest` | $0.70 / $2.10 | 缓存读取 $0.07 |
| Mistral | `mistral-medium-latest` | $1.50 / $7.50 | 缓存读取 $0.15 |

> 上表只是代表型号，完整内置覆盖包含各厂商当前主流与上一代常用型号、带日期快照，以及百炼上的转售型号（`vanchin/`、`siliconflow/`、`ZHIPU/`、`kimi/`、`MiniMax/`、`stepfun/` 等前缀）。

- **上下文长度分档**：按**单次请求的输入 token 总数**（未缓存输入 + 缓存读取 + 缓存写入）落在哪一档，整次请求的所有 token 都按该档单价结算，不是分段累进。Qwen、OpenAI、Claude Haiku 5.5 等都有分档；很多型号则是单一档。
- **缓存**：未缓存输入、缓存读取、缓存写入分别计价，内置了各模型的缓存读取价和缓存写入价。缓存写入存在多档 TTL 时，默认按 **OpenAI 30 分钟 / Anthropic 与 Kimi 5 分钟** 的价格估算；Gemini、xAI、Mistral 等当前无独立写入费的模型按 0 计，其余未单独列写入价的模型按未缓存输入价估算。缓存存储费不计入。
- **峰谷 / 分时**：DeepSeek 官方和百炼的 DeepSeek 按北京时间峰谷计价——周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00 为高峰，其余时段及周末、法定节假日为空闲；百度 ERNIE-5.5-Flash 以北京时间 08:00–22:00 为高峰；硅基流动的 DeepSeek-V4.1-Flash / V4-Flash 在北京时间 02:00–08:00 半价；其余模型全天单一价。时段按每笔用量结算时的会话事件时间判断，跨边界的超长请求可能有细微差异。
- **货币折算**：OpenAI、Anthropic、Google Gemini、xAI、Mistral 的美元原价按 `usdToCny`（默认 `7.1`）折算为人民币后与其他用量相加显示。
- **不含**：限时折扣、Batch / Flex / Fast / 低延迟等特殊处理档位、缓存存储、联网搜索、文件解析 / OCR、工具调用等按次或按量单独计费的项目，以及语音、图像、视频、实时多模态、embedding、rerank 等非纯文本对话模型（按文本 token 计费的视觉理解、OCR 模型已支持）。免费额度不做扣减。
- Meta Llama 的官方 API 已下线，第三方托管价格差异较大，默认不内置；需要时可按实际提供方配置。
- 已知下线的旧型号已加入排除表，不会按同族现价自动套用，会按「未计价」列出 token（如确有需要，可在配置里为它补充价格）。

## 子代理与分支

- 子代理会话会递归汇总：打开的是父会话还是子代理会话，都统计它下面整棵本地子代理树。
- fork 出来的子会话自带父会话的历史 token。父对话汇总它时，只计入**分叉点之后新增的用量**，避免历史部分重复计费；当前打开的子会话页仍显示它自己完整日志的费用。
- `external` 模式的子代理没有本地会话，费用统计不到，明细里会给出未计入的数量提示。

## 配置

内置价目表开箱即用，通常不用改。需要覆盖面单价、修正汇率或为未内置型号补价时，在当前 profile 的 `cordis.patch.yml` 的 patch 层里写：

```yaml
- id: conversation-cost
  config:
    usdToCny: 7.1
    prices:
      deepseek-flash:
        peak:
          input: 2
          cacheRead: 0.04
          cacheWrite: 2
          output: 8
        offPeak:
          input: 1
          cacheRead: 0.02
          cacheWrite: 1
          output: 4
      my-model:
        currency: USD
        input: 3
        output: 12
    providerPrices:
      bailian:
        glm-5.4:
          output: 30
    holidays:
      - '2027-01-01'
```

- `prices` 按模型 id 覆盖，不区分大小写，并忽略点号、下划线、连字符的写法差异。它对该模型的**所有提供方**生效，优先级低于 `providerPrices`。
- `providerPrices` 按提供方 id 单独覆盖某个模型，只对该提供方生效。上面的例子只把 `bailian` 的 `glm-5.4` 输出价改掉，不会影响 `zhipu` 的 `glm-5.4`。提供方 id 按会话上报的值匹配（例如 `bailian`、`deepseek-account`），支持按分段匹配（`deepseek` 也能命中 `deepseek-account`）。
- 覆盖内置模型时，只写想改的字段即可：未写的字段沿用内置值，内置的上下文分档也会保留。写 `peak` / `offPeak` 可以分别改峰谷价；直接写 `input` / `output` 这类平铺字段则两档同价。
- 新增未内置的模型时，平铺字段表示全天单一价；只写 `peak` 或只写 `offPeak` 时，另一档会按峰谷 2 倍 / 一半推算。新模型至少要给出 `input` 与 `output`；未写的 `cacheRead` / `cacheWrite` 默认与 `input` 同价。
- 金额数字默认按人民币理解；写 `currency: 'USD'` 表示按美元原价录入，再按 `usdToCny` 折算。
- `usdToCny` 是美元兑人民币的固定汇率，默认 `7.1`。
- `holidays` 追加额外的北京时间节假日（格式 `YYYY-MM-DD`），只影响 DeepSeek 的峰谷判断。
- 无效的覆盖条目会被忽略，对应模型仍用内置价（如有）；没有任何报价的模型按「未计价」列出 token。
- 价目表在插件激活时读取。改完 `cordis.patch.yml` 要重载插件（例如在 Plugins 页面关闭再启用）或重启 DSH；重载后刷新页面，已打开的页面才会用上新价格。仅修改文件不会热更新，插件也不会联网自动更新价目。

## 安装

设置 → 插件 → 安装，填入包名：

```text
dsh-conversation-cost
```

或走命令行：

```bash
dsh plugin --profile desktop add dsh-conversation-cost
```

装好后刷新 Web GUI 页面。

## 生效范围

- 只在 Web GUI 的消息输入框下方显示；桌面端自带的 Web 前端与浏览器访问的是同一套页面，两边都适用。
- 不限于 DeepSeek 模型：命中内置价目表或自定义价目表的模型都会报价，其余模型按「未计价」单独列出 token。

## 兼容性与已知限制

- 是估算值，不是官方账单；实际扣费以提供方账单为准。
- 同一模型 id 在不同平台价格不同时，依赖提供方 id 识别内置价目；自定义提供方 id 或中转平台可能落到厂商官方价，需用 `providerPrices` 覆盖。
- 区域端点 / 区域部署的价差（例如 Vertex 非全球区域、云厂商跨区域价格）没有单独建模，默认按 Global / 中国内地区域价估算。
- 价目为各厂商官方原价，不含限时活动、资源包、代金券、Batch / Flex 等折扣；有活动价时实际账单可能更低。
- 分时规则按当前价目和会话事件时间近似，不回溯历史上的时段/调价生效日期；旧会话会按当前价目重算，和当时账单可能有差异。
- 上下文分档按单次请求的输入 token 数判断；自定义覆盖不会新增分档阈值。
- 缓存命中价在厂商同时支持隐式与显式缓存时按常见默认口径估算；官方未单独公布缓存单价的型号按未缓存输入价估算；不区分 1 小时 / 12 小时等更长缓存 TTL，也不计缓存存储费。
- 同一模型的思考 / 非思考模式价格不同时（如部分 Qwen Plus 型号），按思考模式输出价估算。
- 只读取会话里已有的用量记录，不额外向模型发请求，也不写入会话日志。
- 界面挂在 Web GUI 输入框下方的统计行；宿主调整这个位置时，最坏表现是胶囊不再出现，不会影响其他交互。

## 价目来源

采集于 2026-12-28，来自各厂商官方定价页：

- DeepSeek：https://api-docs.deepseek.com/zh-cn/quick_start/pricing/
- 阿里云百炼：https://help.aliyun.com/zh/model-studio/model-pricing
- 智谱 GLM：https://docs.bigmodel.cn/cn/guide/start/pricing
- 月之暗面 Kimi：https://platform.kimi.ai/docs/pricing/chat
- MiniMax：https://platform.minimax.cn/docs/pricing/overview
- 阶跃星辰 StepFun：https://platform.stepfun.com/docs/zh/guides/pricing/details
- 火山方舟 Doubao：https://ark.volcengine.com/region:cn-beijing/docs/model-pricing.md
- 百度千帆：https://cloud.baidu.com/doc/qianfan/s/wmh4sv6ya
- 腾讯混元：https://cloud.tencent.com/document/product/1823/130055
- 小米 MiMo：https://mimo.mi.com/docs/zh-CN/price/pay-as-you-go
- 硅基流动：https://www.siliconflow.cn/pricing
- OpenAI：https://developers.openai.com/api/docs/pricing
- Anthropic：https://platform.claude.com/docs/en/about-claude/pricing
- Google Gemini：https://ai.google.dev/gemini-api/docs/pricing
- xAI Grok：https://docs.grok.com/developers/pricing
- Mistral：https://docs.mistral.ai/inference/pricing
