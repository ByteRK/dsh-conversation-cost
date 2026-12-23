# dsh-conversation-cost — 对话费用

![MIT](https://img.shields.io/badge/license-MIT-blue.svg)

仓库：[ByteRK/dsh-conversation-cost](https://github.com/ByteRK/dsh-conversation-cost) · 协议：[MIT](LICENSE)

在消息输入框下方的统计行中新增一个「费用」胶囊，位置在现有的 token 用量和缓存命中胶囊之后。它根据会话日志里提供方上报的 token 数量与 DeepSeek 官方价目表，估算**当前对话**的费用，并把当前会话下的子代理会话费用一并汇总。

点击胶囊可展开明细：

- 当前会话与子代理会话各自的费用
- 若是从父会话 fork 出来的会话，还会标出其中继承自父会话的历史费用
- 未缓存输入、缓存读取、缓存写入、输出的 token 数与金额
- 其中高峰时段、空闲时段的金额
- 按模型（提供方 / 模型）拆分的金额
- 未计价模型及其 token 数

胶囊金额带 `≈` 表示估算；如果存在未计价 token、尚在加载或读取失败/外部的子代理会话，胶囊末尾会显示 `*`，悬停或读屏文案会注明估算不完整，展开明细可查看具体原因。

## 计价规则

内置价格来自 [DeepSeek 官方「模型 & 价格」](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)（人民币 / 百万 tokens）：

| 模型 | 时段 | 缓存命中输入 | 缓存未命中输入 | 输出 |
| --- | --- | --- | --- | --- |
| `deepseek-flash` | 空闲 | 0.02 | 1 | 4 |
| `deepseek-flash` | 高峰 | 0.04 | 2 | 8 |
| `deepseek-v4-pro` | 空闲 | 0.15 | 4.5 | 13.5 |
| `deepseek-v4-pro` | 高峰 | 0.30 | 9 | 27 |

- 旧模型名 `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp` 按 Flash 价计价。
- 高峰时段为北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00；周末、法定节假日及其余时段为空闲价。内置 2026 年法定节假日清单，后续年份请通过插件配置的 `holidays` 补充。
- 高峰/空闲按触发计费的 Session 事件时间（`assistant/attempt` / `assistant/message` 的结算时间）判断，属于近似；DeepSeek 本身按请求时刻计费，跨越时段边界的超长请求可能有细微差异。
- 缓存写入目前 DeepSeek 路由不会上报；若某路由上报了 `cacheWriteTokens`，按**未缓存输入价**计费。
- 不在本插件统计范围内：联网搜索、网页抓取、文件解析/OCR、语音等按次或按量单独计费的项目。

## 子代理与分支

- 子代理会话从每个会话的 `subagentCatalog` 投影递归发现，客户端通过现有的 `session.projections` / `session.observeProjections` 读取并跟随它们的费用。
- 对 fork 出来的子代理，子会话继承了父会话的历史 token。为避免重复计费，父对话汇总子会话时只计入子会话**自有后缀**（`inheritedEventCount` 之后）的费用；当前打开的子会话页仍显示它自己的完整日志费用。
- `external` 模式的子代理没有本地 Session，费用无法统计，明细中会给出数量提示。

## 配置

默认价目表已内置，通常不需要配置。如需覆盖单价，在当前 profile 的 `cordis.patch.yml` 的 patch 层中添加：

```yaml
- id: conversation-cost
  config:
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
        offPeak:
          input: 3
          output: 12
    holidays:
      - '2027-01-01'
```

- `prices` 按模型 id 覆盖；只需写想改的档位/字段，未写的字段沿用内置值或由另一档位按 2 倍/一半推算。新模型至少提供 `offPeak` 或 `peak` 的 `input` 与 `output`。
- `holidays` 追加额外的北京时间节假日（`YYYY-MM-DD`）。
- 价目表在 Host 插件激活时读取。修改 `cordis.patch.yml` 后需要重载插件（例如在 Plugins 页面关闭再启用）或重启 DSH；重载后刷新页面（或等待下一次投影更新）已打开的页面才会显示新价格。仅修改文件不会热更新价目表。

## 安装

本目录是一个 DSH bundle（包名 `dsh-conversation-cost`）。先获取仓库：

```bash
git clone git@github.com:ByteRK/dsh-conversation-cost.git
```

然后在 DSH 的 **Plugins → Add plugin** 中选择本目录安装，或使用 `plugin_manager` 的 `install_bundle`（target 为本目录绝对路径）。插件会向当前 profile 的所有会话注册 `conversationCost` 会话投影，并向 Web 页面的 `conversation.composer.dock` 槽位注册一个 id 为 `conversation-cost` 的条目。

## 局限

- 是估算值，不是官方账单；实际扣费以 DeepSeek 账单为准。
- 价目表按模型 id 匹配，不区分提供方；不同提供方对同名模型的不同定价需要用不同模型 id 或修改价目表。
- 价格表为空/配置无效时，会回退到内置单价并给出 Host 警告。
- 本插件只读 Session 投影，不发起额外模型请求，也不写入会话日志。

## 开发与发布

本插件的 Host 端和浏览器端都是直接可运行的 JavaScript，没有单独的编译步骤；npm 打包时会生成最终的发布包。GitHub Actions 中：

- 推送 `main` 或创建 PR 时运行 `.github/workflows/checks.yml`（语法检查、测试、`npm pack --dry-run`）。
- 推送 `v*` 标签时运行 `.github/workflows/release.yml`（校验标签与版本、测试、发布到 npm）。

本地可运行：

```bash
npm run check        # 语法检查
npm test             # 单元测试
npm pack --dry-run   # 预览将发布的文件
```

### 发布到 npm

1. **首次发布**（包在 npm 上尚不存在时，OIDC 还不能用于第一次发布）：

   ```bash
   npm login
   npm test
   npm publish --access public
   ```

2. 首次发布后，在 npmjs.com 的 `dsh-conversation-cost` 包页面进入 **Settings → Trusted publishing**，添加 GitHub Actions：

   - Organization or user：`ByteRK`
   - Repository：`dsh-conversation-cost`
   - Workflow filename：`release.yml`
   - Environment：留空

3. 之后的发布只需更新版本并推送标签：

   ```bash
   npm version patch   # 或 minor / major
   git push --follow-tags
   ```

   推送 `v*` 标签会触发 `release.yml`，校验标签与 `package.json` 版本一致后通过 OIDC 调用 `npm publish`，不需要保存长期 npm token。

若不想使用 Trusted Publishing，可以在 npm 生成 Automation/Granular token，保存为 GitHub 仓库 Secret（例如 `NPM_TOKEN`），并在 `release.yml` 的发布步骤中添加 `NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}`。详细说明见 [npm Trusted publishing](https://docs.npmjs.com/trusted-publishers)。

## 协议

本项目采用 [MIT License](LICENSE)。
