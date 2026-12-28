/* Client half of the conversation-cost bundle: a cost pill below the composer.
 *
 * The current Session's cost arrives as the Host `conversationCost` wire
 * projection. Descendant subagent Sessions are discovered from each Session's
 * `subagentCatalog` projection and followed through the existing
 * `session.projections` / `session.observeProjections` Remote methods. */
window.__ModuleLoader__.load({
  id: 'dsh-conversation-cost',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const NS = 'conversationCost'

    const zh = {
      'pill.label': '费用',
      'pill.unpriced': '未计价',
      'pill.title': '对话费用估算：{value}',
      'pill.titleIncomplete': '对话费用估算：{value}（部分用量未计入）',
      'dialog.title': '对话费用（估算）',
      'dialog.currentSession': '当前会话',
      'dialog.subagents': '子代理会话（{count} 个）',
      'dialog.unavailable': '{count} 个子代理会话费用不可用',
      'dialog.external': '另有 {count} 个外部子代理未计入',
      'dialog.loading': '{count} 个子代理会话仍在加载',
      'dialog.inherited': '其中继承自父会话',
      'dialog.input': '未缓存输入',
      'dialog.cacheRead': '缓存读取',
      'dialog.cacheWrite': '缓存写入',
      'dialog.output': '输出',
      'dialog.peak': '其中高峰时段',
      'dialog.offPeak': '其中空闲时段',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': '按模型',
      'dialog.unpriced': '未计价',
      'dialog.unpricedTokens': '未计价 token',
      'dialog.unpricedModels': '未计价模型',
      'dialog.unknownModel': '未知模型',
      'dialog.note1': '费用按各提供方公开价目估算：DeepSeek 按北京时间峰谷计价（工作日 9:00–12:00、14:00–18:00 为高峰，其余时段及周末、法定节假日为空闲），其他厂商按各自价目表计费。费用含子代理会话。',
      'dialog.note2': '长上下文按单次请求的输入 token 数分档；美元价目按固定汇率折算为人民币。不含缓存存储、Batch/限时优惠及联网搜索、文件解析等按次费用。可在插件配置中调整价目表与汇率。',
    }

    const en = {
      'pill.label': 'Cost',
      'pill.unpriced': 'Not priced',
      'pill.title': 'Estimated conversation cost: {value}',
      'pill.titleIncomplete': 'Estimated conversation cost: {value} (some usage not included)',
      'dialog.title': 'Conversation cost (estimate)',
      'dialog.currentSession': 'This session',
      'dialog.subagents': 'Subagent sessions ({count})',
      'dialog.unavailable': '{count} subagent session(s) unavailable',
      'dialog.external': '{count} external subagent(s) not included',
      'dialog.loading': '{count} subagent session(s) still loading',
      'dialog.inherited': 'of which inherited from parent',
      'dialog.input': 'Uncached input',
      'dialog.cacheRead': 'Cached input',
      'dialog.cacheWrite': 'Cache write',
      'dialog.output': 'Output',
      'dialog.peak': 'of which peak hours',
      'dialog.offPeak': 'of which off-peak hours',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': 'By model',
      'dialog.unpriced': 'Not priced',
      'dialog.unpricedTokens': 'Unpriced tokens',
      'dialog.unpricedModels': 'Unpriced models',
      'dialog.unknownModel': 'Unknown model',
      'dialog.note1': 'Estimated from each provider’s published price list: DeepSeek uses Beijing-time peak pricing (weekdays 9:00–12:00 and 14:00–18:00 are peak; other hours, weekends, and public holidays are off-peak). Other vendors are priced by their own schedules. Subagent sessions are included.',
      'dialog.note2': 'Long context is priced by the input tokens of each request; USD prices are converted to CNY at a fixed rate. Excludes cache storage, Batch/limited-time discounts, web search, file parsing, and other per-use charges. Adjust prices and the exchange rate in the plugin config.',
    }

    const ja = {
      'pill.label': '費用',
      'pill.unpriced': '未計算',
      'pill.title': '会話の推定費用：{value}',
      'pill.titleIncomplete': '会話の推定費用：{value}（一部の使用量が含まれていません）',
      'dialog.title': '会話費用（推定）',
      'dialog.currentSession': 'このセッション',
      'dialog.subagents': 'サブエージェントセッション（{count} 件）',
      'dialog.unavailable': '{count} 件のサブエージェントセッションの費用を取得できません',
      'dialog.external': '外部サブエージェント {count} 件は含まれていません',
      'dialog.loading': '{count} 件のサブエージェントセッションを読み込み中',
      'dialog.inherited': 'うち親セッションから継承',
      'dialog.input': 'キャッシュされていない入力',
      'dialog.cacheRead': 'キャッシュ済み入力',
      'dialog.cacheWrite': 'キャッシュ書き込み',
      'dialog.output': '出力',
      'dialog.peak': 'うちピーク時間帯',
      'dialog.offPeak': 'うちオフピーク時間帯',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': 'モデル別',
      'dialog.unpriced': '未計算',
      'dialog.unpricedTokens': '未計算トークン',
      'dialog.unpricedModels': '未計算モデル',
      'dialog.unknownModel': '不明なモデル',
      'dialog.note1': '各プロバイダーの公開料金表で概算します。DeepSeek は北京時間のピーク料金（平日 9:00–12:00、14:00–18:00 がピーク、それ以外の時間帯・週末・法定休日はオフピーク）を適用し、その他のベンダーは各社の料金表に従います。サブエージェントのセッションを含みます。',
      'dialog.note2': '長いコンテキストはリクエストごとの入力トークン数で段階的に計算します。米ドル建ての料金は固定為替レートで人民元に換算します。キャッシュ保存料、Batch・期間限定割引、Web 検索やファイル解析などの都度課金は含みません。料金表と為替レートはプラグイン設定で変更できます。',
    }

    const de = {
      'pill.label': 'Kosten',
      'pill.unpriced': 'Nicht bepreist',
      'pill.title': 'Geschätzte Gesprächskosten: {value}',
      'pill.titleIncomplete': 'Geschätzte Gesprächskosten: {value} (einige Nutzung nicht enthalten)',
      'dialog.title': 'Gesprächskosten (Schätzung)',
      'dialog.currentSession': 'Diese Sitzung',
      'dialog.subagents': 'Unteragenten-Sitzungen ({count})',
      'dialog.unavailable': '{count} Unteragenten-Sitzung(en) nicht verfügbar',
      'dialog.external': '{count} externe Unteragenten nicht enthalten',
      'dialog.loading': '{count} Unteragenten-Sitzung(en) werden noch geladen',
      'dialog.inherited': 'davon von der übergeordneten Sitzung geerbt',
      'dialog.input': 'Nicht zwischengespeicherte Eingabe',
      'dialog.cacheRead': 'Zwischengespeicherte Eingabe',
      'dialog.cacheWrite': 'Cache-Schreiben',
      'dialog.output': 'Ausgabe',
      'dialog.peak': 'davon Stoßzeiten',
      'dialog.offPeak': 'davon Nebenzeit',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': 'Nach Modell',
      'dialog.unpriced': 'Nicht bepreist',
      'dialog.unpricedTokens': 'Nicht bepreiste Tokens',
      'dialog.unpricedModels': 'Nicht bepreiste Modelle',
      'dialog.unknownModel': 'Unbekanntes Modell',
      'dialog.note1': 'Geschätzt aus den veröffentlichten Preislisten der Anbieter: DeepSeek rechnet nach Pekinger Zeit (werktags 9:00–12:00 und 14:00–18:00 Stoßzeit; übrige Zeiten, Wochenenden und Feiertage Nebenzeit). Andere Anbieter werden nach ihren eigenen Regeln berechnet. Unteragenten-Sitzungen sind enthalten.',
      'dialog.note2': 'Langer Kontext wird nach den Eingabe-Tokens der jeweiligen Anfrage gestaffelt berechnet; USD-Preise werden zu einem festen Kurs in CNY umgerechnet. Ohne Cache-Speicherkosten, Batch-/befristete Rabatte sowie nutzungsabhängige Gebühren wie Websuche oder Dateianalyse. Preise und Wechselkurs lassen sich in der Plugin-Konfiguration anpassen.',
    }

    const fr = {
      'pill.label': 'Coût',
      'pill.unpriced': 'Non tarifé',
      'pill.title': 'Coût estimé de la conversation : {value}',
      'pill.titleIncomplete': 'Coût estimé de la conversation : {value} (une partie de l’usage n’est pas prise en compte)',
      'dialog.title': 'Coût de la conversation (estimation)',
      'dialog.currentSession': 'Cette session',
      'dialog.subagents': 'Sessions de sous-agent ({count})',
      'dialog.unavailable': '{count} session(s) de sous-agent indisponible(s)',
      'dialog.external': '{count} sous-agent(s) externe(s) non inclus',
      'dialog.loading': '{count} session(s) de sous-agent en cours de chargement',
      'dialog.inherited': 'dont hérité de la session parente',
      'dialog.input': 'Entrée non mise en cache',
      'dialog.cacheRead': 'Entrée en cache',
      'dialog.cacheWrite': 'Écriture de cache',
      'dialog.output': 'Sortie',
      'dialog.peak': 'dont heures de pointe',
      'dialog.offPeak': 'dont heures creuses',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': 'Par modèle',
      'dialog.unpriced': 'Non tarifé',
      'dialog.unpricedTokens': 'Jetons non tarifés',
      'dialog.unpricedModels': 'Modèles non tarifés',
      'dialog.unknownModel': 'Modèle inconnu',
      'dialog.note1': 'Estimation d’après les tarifs publics de chaque fournisseur : DeepSeek applique les heures de pointe à l’heure de Beijing (en semaine 9:00–12:00 et 14:00–18:00 ; le reste, les week-ends et jours fériés sont hors pointe). Les autres fournisseurs suivent leurs propres règles. Les sessions de sous-agents sont incluses.',
      'dialog.note2': 'Les contextes longs sont facturés par paliers selon les jetons d’entrée de chaque requête ; les prix en USD sont convertis en CNY à un taux fixe. Hors stockage du cache, remises Batch/limitées dans le temps et frais à l’usage (recherche web, analyse de fichiers, etc.). Tarifs et taux de change réglables dans la configuration du plugin.',
    }

    const es = {
      'pill.label': 'Coste',
      'pill.unpriced': 'Sin precio',
      'pill.title': 'Coste estimado de la conversación: {value}',
      'pill.titleIncomplete': 'Coste estimado de la conversación: {value} (parte del uso no está incluida)',
      'dialog.title': 'Coste de la conversación (estimación)',
      'dialog.currentSession': 'Esta sesión',
      'dialog.subagents': 'Sesiones de subagente ({count})',
      'dialog.unavailable': '{count} sesión(es) de subagente no disponible(s)',
      'dialog.external': '{count} subagente(s) externo(s) no incluido(s)',
      'dialog.loading': '{count} sesión(es) de subagente aún cargando',
      'dialog.inherited': 'de los cuales heredados de la sesión superior',
      'dialog.input': 'Entrada sin caché',
      'dialog.cacheRead': 'Entrada en caché',
      'dialog.cacheWrite': 'Escritura en caché',
      'dialog.output': 'Salida',
      'dialog.peak': 'de las cuales horas punta',
      'dialog.offPeak': 'de las cuales horas valle',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': 'Por modelo',
      'dialog.unpriced': 'Sin precio',
      'dialog.unpricedTokens': 'Tokens sin precio',
      'dialog.unpricedModels': 'Modelos sin precio',
      'dialog.unknownModel': 'Modelo desconocido',
      'dialog.note1': 'Estimado con las tarifas públicas de cada proveedor: DeepSeek aplica horas punta en hora de Beijing (días laborables 9:00–12:00 y 14:00–18:00; el resto, fines de semana y festivos son horas valle). Otros proveedores siguen sus propias reglas. Se incluyen las sesiones de subagentes.',
      'dialog.note2': 'El contexto largo se tarifa por tramos según los tokens de entrada de cada solicitud; los precios en USD se convierten a CNY a un tipo de cambio fijo. No incluye almacenamiento de caché, descuentos Batch o por tiempo limitado ni cargos por uso como búsqueda web o análisis de archivos. Precios y tipo de cambio ajustables en la configuración del plugin.',
    }

    const ru = {
      'pill.label': 'Стоимость',
      'pill.unpriced': 'Без цены',
      'pill.title': 'Оценка стоимости диалога: {value}',
      'pill.titleIncomplete': 'Оценка стоимости диалога: {value} (часть использования не учтена)',
      'dialog.title': 'Стоимость диалога (оценка)',
      'dialog.currentSession': 'Этот сеанс',
      'dialog.subagents': 'Сеансы субагентов ({count})',
      'dialog.unavailable': '{count} сеанс(ов) субагента недоступно',
      'dialog.external': '{count} внешн. субагентов не включено',
      'dialog.loading': '{count} сеанс(ов) субагентов ещё загружается',
      'dialog.inherited': 'в том числе унаследовано от родительского сеанса',
      'dialog.input': 'Некэшированный ввод',
      'dialog.cacheRead': 'Кэшированный ввод',
      'dialog.cacheWrite': 'Запись в кэш',
      'dialog.output': 'Вывод',
      'dialog.peak': 'в том числе часы пик',
      'dialog.offPeak': 'в том числе непиковые часы',
      'dialog.tokenAmount': '{tokens} ток · {cost}',
      'dialog.modelsTitle': 'По модели',
      'dialog.unpriced': 'Без цены',
      'dialog.unpricedTokens': 'Токены без цены',
      'dialog.unpricedModels': 'Модели без цены',
      'dialog.unknownModel': 'Неизвестная модель',
      'dialog.note1': 'Оценка по опубликованным тарифам провайдеров: DeepSeek использует пиковые часы по пекинскому времени (по будням 9:00–12:00 и 14:00–18:00; остальное время, выходные и праздники — непиковые). Остальные провайдеры считаются по их тарифам. Сеансы субагентов включены.',
      'dialog.note2': 'Длинный контекст тарифицируется по ступеням в зависимости от входных токенов запроса; цены в USD переводятся в CNY по фиксированному курсу. Не включает хранение кэша, Batch/временные скидки и разовые расходы вроде веб-поиска или разбора файлов. Тарифы и курс можно изменить в настройках плагина.',
    }

    const pt = {
      'pill.label': 'Custo',
      'pill.unpriced': 'Sem preço',
      'pill.title': 'Custo estimado da conversa: {value}',
      'pill.titleIncomplete': 'Custo estimado da conversa: {value} (parte do uso não incluída)',
      'dialog.title': 'Custo da conversa (estimativa)',
      'dialog.currentSession': 'Esta sessão',
      'dialog.subagents': 'Sessões de subagente ({count})',
      'dialog.unavailable': '{count} sessão(ões) de subagente indisponível(is)',
      'dialog.external': '{count} subagente(s) externo(s) não incluído(s)',
      'dialog.loading': '{count} sessão(ões) de subagente ainda em carregamento',
      'dialog.inherited': 'dos quais herdados da sessão pai',
      'dialog.input': 'Entrada sem cache',
      'dialog.cacheRead': 'Entrada em cache',
      'dialog.cacheWrite': 'Gravação em cache',
      'dialog.output': 'Saída',
      'dialog.peak': 'dos quais horário de pico',
      'dialog.offPeak': 'dos quais fora de pico',
      'dialog.tokenAmount': '{tokens} tok · {cost}',
      'dialog.modelsTitle': 'Por modelo',
      'dialog.unpriced': 'Sem preço',
      'dialog.unpricedTokens': 'Tokens sem preço',
      'dialog.unpricedModels': 'Modelos sem preço',
      'dialog.unknownModel': 'Modelo desconhecido',
      'dialog.note1': 'Estimativa pelas tabelas públicas de cada provedor: a DeepSeek usa horário de pico de Pequim (dias úteis 9:00–12:00 e 14:00–18:00; demais horários, fins de semana e feriados são fora de pico). Outros provedores seguem suas próprias regras. Sessões de subagentes incluídas.',
      'dialog.note2': 'Contextos longos são cobrados por faixas conforme os tokens de entrada de cada solicitação; preços em USD são convertidos para CNY a uma taxa fixa. Não inclui armazenamento de cache, descontos Batch/temporários nem cobranças por uso como busca na web ou análise de arquivos. Preços e câmbio ajustáveis na configuração do plugin.',
    }

    const STYLE = `
.dsh-cost-anchor {
  display: inline-flex;
  min-width: 0;
  font-size: calc(var(--dsh-content-font-size-secondary, 13px) - 1px);
  line-height: calc(20px + var(--dsh-content-font-delta-secondary, 0px));
  anchor-name: var(--dsh-cost-anchor);
}
.dsh-cost-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  box-sizing: border-box;
  max-width: 100%;
  padding: 1px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-variant-numeric: tabular-nums;
  line-height: inherit;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-cost-pill svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.dsh-cost-pill[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
  color: var(--dsw-alias-label-secondary);
}
@media (hover: hover) {
  .dsh-cost-pill:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}
.dsh-cost-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsh-cost-prefix,
.dsh-cost-mark {
  flex: none;
}
.dsh-cost-panel {
  position: fixed;
  z-index: 1100;
  box-sizing: border-box;
  width: max-content;
  min-width: min(300px, calc(100vw - 24px));
  max-width: min(440px, calc(100vw - 24px));
  padding: 16px;
  border: 0;
  border-radius: var(--dsw-radius-lg);
  background: var(--dsw-specific-menu);
  backdrop-filter: var(--dsw-menu-backdrop-filter);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l1);
  box-shadow: var(--dsw-elevation-prominent);
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
  cursor: default;
  max-height: calc(100dvh - 12px - max(12px, var(--dsh-frame-overlay-top, 12px)));
  overflow-x: hidden;
  overflow-y: auto;
  --dsh-scrollbar-thumb: var(--dsw-alias-scrollbar-bg-l2);
  --dsh-scrollbar-thumb-hover: var(--dsw-alias-scrollbar-hover-l2);
  position-anchor: var(--dsh-cost-anchor);
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: anchor(left);
  right: 12px;
  position-try-fallbacks: --dsh-cost-window, --dsh-cost-opposite, --dsh-cost-wide-opposite, --dsh-cost-tall, --dsh-cost-viewport;
  align-self: end;
  justify-self: start;
  height: fit-content;
  min-height: 0;
  margin: 0;
}
.dsh-cost-panel:focus {
  outline: none;
}
.dsh-cost-title {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 8px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-cost-title-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsh-cost-title-label svg {
  width: 14px;
  height: 14px;
  flex: none;
}
.dsh-cost-title-value {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.dsh-cost-rule {
  margin-bottom: 10px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}
.dsh-cost-details {
  display: grid;
  grid-template-columns: minmax(76px, auto) minmax(0, 1fr);
  gap: 6px 16px;
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
}
.dsh-cost-details dt,
.dsh-cost-details dd {
  min-width: 0;
  margin: 0;
}
.dsh-cost-details dd {
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
  text-align: right;
}
.dsh-cost-details .dsh-cost-route {
  overflow-wrap: anywhere;
}
.dsh-cost-section {
  margin: 12px 0 6px;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-cost-note {
  margin-top: 10px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-cost-note + .dsh-cost-note {
  margin-top: 4px;
}
.dsh-cost-warning {
  color: var(--dsw-alias-label-secondary);
}
@position-try --dsh-cost-window {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: calc(anchor(top) + 8px);
  left: 12px;
  right: 12px;
  margin: 0;
  align-self: safe end;
  justify-self: safe end;
}
@position-try --dsh-cost-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  align-self: start;
}
@position-try --dsh-cost-wide-opposite {
  top: calc(anchor(bottom) + 8px);
  bottom: 12px;
  left: 12px;
  right: 12px;
  align-self: start;
  justify-self: safe end;
}
@position-try --dsh-cost-tall {
  position-area: none;
  top: max(12px, var(--dsh-frame-overlay-top, 12px));
  bottom: 12px;
  left: anchor(left);
  right: 12px;
  margin: 0;
  align-self: safe start;
  justify-self: start;
}
@position-try --dsh-cost-viewport {
  position-area: none;
  inset: max(12px, var(--dsh-frame-overlay-top, 12px)) 12px 12px;
  margin: 0;
  align-self: safe start;
  justify-self: safe end;
}
`

    function CoinIcon() {
      return h('svg', {
        viewBox: '0 0 16 16', width: 14, height: 14, 'aria-hidden': true, focusable: 'false',
      },
      h('circle', { cx: 8, cy: 8, r: 6.5, fill: 'none', stroke: 'currentColor', strokeWidth: 1.3 }),
      h('path', {
        d: 'M5 5.2l3 3.1 3-3.1M8 8.3V12M5.8 9.6h4.4M5.8 11h4.4',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.2,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    // ---- numeric formatting ----

    function formatAmount(value, pill) {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0) return '—'
      let digits
      if (n === 0) digits = 2
      else if (pill) digits = n < 0.0001 ? 6 : n < 1 ? 4 : 2
      else digits = Math.max(2, Math.min(8, 2 - Math.floor(Math.log10(n))))
      return '¥' + n.toFixed(digits)
    }

    function formatPillAmount(value) {
      return '≈' + formatAmount(value, true)
    }

    function formatTokens(value) {
      const n = Math.max(0, Math.round(Number(value) || 0))
      try { return n.toLocaleString() } catch (error) { return String(n) }
    }

    // ---- aggregation ----

    function addPart(target, part) {
      if (!part || typeof part !== 'object') return
      const { cost, tokens } = part
      if (cost && typeof cost === 'object') {
        for (const key of ['input', 'cacheRead', 'cacheWrite', 'output', 'total']) target.cost[key] += Number(cost[key]) || 0
      }
      if (tokens && typeof tokens === 'object') {
        for (const key of ['input', 'cacheRead', 'cacheWrite', 'output', 'total']) target.tokens[key] += Number(tokens[key]) || 0
      }
      target.peakCost += Number(part.peakCost) || 0
      target.offPeakCost += Number(part.offPeakCost) || 0
      target.unpricedTokens += Number(part.unpricedTokens) || 0
      for (const name of Array.isArray(part.unpricedModels) ? part.unpricedModels : []) target.unpricedModels.add(name)
      for (const model of Array.isArray(part.models) ? part.models : []) {
        if (!model || typeof model !== 'object') continue
        const key = `${model.provider || ''}\u0000${model.model || ''}`
        const existing = target.models.get(key)
        if (existing === undefined) {
          target.models.set(key, {
            provider: model.provider || '',
            model: model.model || '',
            priced: !!model.priced,
            cost: Number(model.cost) || 0,
            tokens: {
              input: Number(model.tokens?.input) || 0,
              cacheRead: Number(model.tokens?.cacheRead) || 0,
              cacheWrite: Number(model.tokens?.cacheWrite) || 0,
              output: Number(model.tokens?.output) || 0,
              total: Number(model.tokens?.total) || 0,
            },
          })
        } else {
          existing.priced = existing.priced || !!model.priced
          existing.cost += Number(model.cost) || 0
          for (const bucket of ['input', 'cacheRead', 'cacheWrite', 'output', 'total']) {
            existing.tokens[bucket] += Number(model.tokens?.[bucket]) || 0
          }
        }
      }
    }

    function mergeParts(parts) {
      const target = {
        cost: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0 },
        tokens: { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0 },
        peakCost: 0,
        offPeakCost: 0,
        unpricedTokens: 0,
        unpricedModels: new Set(),
        models: new Map(),
      }
      for (const part of parts) addPart(target, part)
      const models = [...target.models.values()].sort((left, right) =>
        right.tokens.total - left.tokens.total
        || left.provider.localeCompare(right.provider)
        || left.model.localeCompare(right.model))
      return {
        cost: target.cost,
        tokens: target.tokens,
        peakCost: target.peakCost,
        offPeakCost: target.offPeakCost,
        unpricedTokens: target.unpricedTokens,
        unpricedModels: [...target.unpricedModels].sort(),
        models,
      }
    }

    // ---- descendant Session following ----

    function sleep(ms, signal) {
      return new Promise((resolve) => {
        if (signal.aborted) { resolve(); return }
        const timer = setTimeout(done, ms)
        function done() {
          clearTimeout(timer)
          signal.removeEventListener('abort', done)
          resolve()
        }
        signal.addEventListener('abort', done, { once: true })
      })
    }

    /**
     * Follow every local descendant Session of one root Session. The root's own
     * cost/catalog remain owned by `useProjection`; this hook only maintains
     * descendants, each with one projection stream that reconnects with a new
     * baseline after a transport loss.
     */
    function useDescendantCosts(ctx, rootSessionId, rootCatalog) {
      const [, setVersion] = React.useState(0)
      const nodesRef = React.useRef(new Map())
      const ensureRef = React.useRef(null)
      const bump = React.useCallback(() => setVersion(value => value + 1), [])

      React.useEffect(() => {
        const nodes = new Map()
        nodesRef.current = nodes
        const controllers = new Map()
        const seen = new Set()
        let disposed = false
        bump()

        const notify = () => { if (!disposed) bump() }

        function ensure(catalog) {
          if (disposed || !Array.isArray(catalog)) return
          for (const entry of catalog) {
            if (!entry || typeof entry.id !== 'string' || entry.id === '' || entry.id === rootSessionId) continue
            if (entry.mode === 'external') continue
            if (seen.has(entry.id)) continue
            seen.add(entry.id)
            void watch(entry.id)
          }
        }
        ensureRef.current = ensure

        async function watch(id) {
          const node = {
            id, root: rootSessionId, status: 'loading', cost: null, catalog: null, loaded: false, costLoaded: false,
          }
          nodes.set(id, node)
          notify()
          const controller = new AbortController()
          controllers.set(id, controller)
          const { signal } = controller
          let failures = 0
          let missing = 0

          const applyValues = (values) => {
            if (!values || typeof values !== 'object') return
            if (Object.prototype.hasOwnProperty.call(values, 'conversationCost')) {
              node.cost = values.conversationCost || null
              node.costLoaded = node.cost !== null
              node.loaded = true
            }
            if (Object.prototype.hasOwnProperty.call(values, 'subagentCatalog')) {
              node.catalog = Array.isArray(values.subagentCatalog) ? values.subagentCatalog : null
              ensure(node.catalog)
              node.loaded = true
            }
            if (node.loaded) node.status = 'ready'
          }

          while (!disposed && !signal.aborted) {
            try {
              const handle = ctx.remote.session.observeProjections({ sessionId: id }, signal)
              for await (const frame of handle) {
                if (disposed || signal.aborted) break
                if (!frame || typeof frame !== 'object') continue
                if (frame.type === 'ready') {
                  let result
                  try {
                    result = await ctx.remote.session.projections({ sessionId: id }, signal)
                  } catch (error) {
                    if (disposed || signal.aborted) break
                    if (!node.loaded) {
                      node.status = 'error'
                      notify()
                    }
                    throw error
                  }
                  if (disposed || signal.aborted) break
                  if (result && result.ok && result.value && result.value.values) {
                    applyValues(result.value.values)
                    node.loaded = true
                    node.status = 'ready'
                    failures = 0
                    missing = 0
                    notify()
                  } else if (result && result.ok) {
                    // The baseline reports no such Session (or no projections).
                    // Child catalogs can race Session admission, so allow a few
                    // reconnects before treating the entry as permanently absent.
                    missing += 1
                    if (!node.loaded) {
                      node.status = 'error'
                      notify()
                    }
                    if (missing >= 3) {
                      node.status = 'error'
                      notify()
                      return
                    }
                    throw new Error('conversation-cost: subagent baseline missing')
                  } else {
                    if (!node.loaded) {
                      node.status = 'error'
                      notify()
                    }
                    throw new Error('conversation-cost: subagent baseline unavailable')
                  }
                } else if (frame.type === 'projection' && Array.isArray(frame.changes)) {
                  let applied = false
                  for (const change of frame.changes) {
                    if (!change || typeof change.key !== 'string') continue
                    if (change.key === 'conversationCost') {
                      node.cost = change.val || null
                      node.costLoaded = node.cost !== null
                      node.loaded = true
                      node.status = 'ready'
                      applied = true
                    } else if (change.key === 'subagentCatalog') {
                      node.catalog = Array.isArray(change.val) ? change.val : null
                      ensure(node.catalog)
                      node.loaded = true
                      node.status = 'ready'
                      applied = true
                    }
                  }
                  if (applied) {
                    failures = 0
                    missing = 0
                  }
                  notify()
                }
              }
            } catch (error) {
              if (disposed || signal.aborted) break
              failures += 1
              if (!node.loaded) {
                node.status = 'error'
                notify()
              }
            }
            if (disposed || signal.aborted) break
            const delay = Math.min(30000, 2000 * (2 ** Math.min(failures, 4)))
            await sleep(delay, signal)
          }
        }

        return () => {
          disposed = true
          ensureRef.current = null
          for (const controller of controllers.values()) controller.abort()
          controllers.clear()
          nodes.clear()
          seen.clear()
        }
      }, [ctx, rootSessionId, bump])

      React.useEffect(() => {
        if (ensureRef.current !== null) ensureRef.current(Array.isArray(rootCatalog) ? rootCatalog : [])
      }, [rootCatalog])

      return [...nodesRef.current.values()].filter(node => node.root === rootSessionId)
    }

    // ---- rendering ----

    function row(key, label, value, dtClass, ddClass) {
      return h(React.Fragment, { key },
        h('dt', dtClass === undefined ? null : { className: dtClass }, label),
        h('dd', ddClass === undefined ? null : { className: ddClass }, value))
    }

    function CostPill(props) {
      const { useProjection, sessionId, t, ctx } = props
      const rootView = useProjection('conversationCost')
      const catalog = useProjection('subagentCatalog')
      const nodes = useDescendantCosts(ctx, sessionId, catalog)
      const [openSession, setOpenSession] = React.useState(null)
      const open = openSession === sessionId
      const rootRef = React.useRef(null)
      const triggerRef = React.useRef(null)
      const panelRef = React.useRef(null)
      const anchorRef = React.useRef(null)
      if (anchorRef.current === null) {
        anchorRef.current = '--dsh-cost-' + Math.random().toString(36).slice(2, 10)
      }
      const anchorName = anchorRef.current
      const panelId = anchorName + '-panel'

      React.useEffect(() => { setOpenSession(null) }, [sessionId])

      React.useEffect(() => {
        if (!open) return () => {}
        if (panelRef.current && typeof panelRef.current.focus === 'function') panelRef.current.focus()
        const close = () => setOpenSession(current => current === sessionId ? null : current)
        const onOutside = (event) => {
          if (panelRef.current && panelRef.current.contains(event.target)) return
          if (rootRef.current && rootRef.current.contains(event.target)) return
          close()
        }
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          close()
          if (triggerRef.current && typeof triggerRef.current.focus === 'function') triggerRef.current.focus()
        }
        document.addEventListener('pointerdown', onOutside, true)
        document.addEventListener('click', onOutside, true)
        document.addEventListener('keydown', onKey)
        return () => {
          document.removeEventListener('pointerdown', onOutside, true)
          document.removeEventListener('click', onOutside, true)
          document.removeEventListener('keydown', onKey)
        }
      }, [open, sessionId])

      if (!rootView || typeof rootView !== 'object' || !rootView.total) return null

      const rootPart = rootView.total
      const childParts = []
      let subagentCost = 0
      let unavailableCount = 0
      let loadingCount = 0
      for (const node of nodes) {
        if (node.status === 'error' || (node.status !== 'loading' && !node.costLoaded)) unavailableCount += 1
        if (node.status === 'loading') loadingCount += 1
        if (node.cost && node.cost.own) {
          childParts.push(node.cost.own)
          subagentCost += Number(node.cost.own.cost?.total) || 0
        }
      }
      const merged = mergeParts([rootPart, ...childParts])
      let externalCount = 0
      for (const entry of Array.isArray(catalog) ? catalog : []) {
        if (entry && entry.mode === 'external') externalCount += 1
      }
      for (const node of nodes) {
        for (const entry of Array.isArray(node.catalog) ? node.catalog : []) {
          if (entry && entry.mode === 'external') externalCount += 1
        }
      }
      if (!(merged.tokens.total > 0)) return null

      const pricedTokens = Math.max(0, merged.tokens.total - merged.unpricedTokens)
      const unpricedOnly = pricedTokens <= 0 && merged.unpricedTokens > 0
      const amountText = formatPillAmount(merged.cost.total)
      const amountLabel = unpricedOnly ? t('pill.unpriced') : amountText
      const incomplete = merged.unpricedTokens > 0 || unavailableCount > 0 || externalCount > 0 || loadingCount > 0
      const ownCostTotal = Number(rootView.own?.cost?.total)
      const inheritedCost = Number.isFinite(ownCostTotal)
        ? Math.max(0, (Number(rootPart.cost?.total) || 0) - ownCostTotal)
        : 0
      const title = t(incomplete ? 'pill.titleIncomplete' : 'pill.title', { value: amountLabel })

      let panel = null
      if (open) {
        const rows = []
        if (nodes.length > 0 || externalCount > 0 || inheritedCost > 0) {
          rows.push(row('current', t('dialog.currentSession'), formatAmount(rootPart.cost?.total)))
          if (inheritedCost > 0) {
            rows.push(row('inherited', t('dialog.inherited'), formatAmount(inheritedCost)))
          }
          if (nodes.length > 0) {
            rows.push(row('subagents', t('dialog.subagents', { count: nodes.length }), formatAmount(subagentCost)))
          }
        }
        rows.push(row('input', t('dialog.input'), t('dialog.tokenAmount', {
          tokens: formatTokens(merged.tokens.input), cost: formatAmount(merged.cost.input),
        })))
        rows.push(row('cacheRead', t('dialog.cacheRead'), t('dialog.tokenAmount', {
          tokens: formatTokens(merged.tokens.cacheRead), cost: formatAmount(merged.cost.cacheRead),
        })))
        if (merged.tokens.cacheWrite > 0) {
          rows.push(row('cacheWrite', t('dialog.cacheWrite'), t('dialog.tokenAmount', {
            tokens: formatTokens(merged.tokens.cacheWrite), cost: formatAmount(merged.cost.cacheWrite),
          })))
        }
        rows.push(row('output', t('dialog.output'), t('dialog.tokenAmount', {
          tokens: formatTokens(merged.tokens.output), cost: formatAmount(merged.cost.output),
        })))
        if (merged.peakCost + merged.offPeakCost > 0) {
          rows.push(row('peak', t('dialog.peak'), formatAmount(merged.peakCost)))
          rows.push(row('offPeak', t('dialog.offPeak'), formatAmount(merged.offPeakCost)))
        }
        if (merged.unpricedTokens > 0) {
          rows.push(row('unpricedTokens', t('dialog.unpricedTokens'), `${formatTokens(merged.unpricedTokens)} tok`))
          const names = merged.unpricedModels.length > 0 ? merged.unpricedModels.join(', ') : t('dialog.unknownModel')
          rows.push(row('unpricedModels', t('dialog.unpricedModels'), names, undefined, 'dsh-cost-route'))
        }

        const warnings = []
        if (unavailableCount > 0) warnings.push(h('div', { className: 'dsh-cost-note dsh-cost-warning', key: 'unavailable' }, t('dialog.unavailable', { count: unavailableCount })))
        if (externalCount > 0) warnings.push(h('div', { className: 'dsh-cost-note dsh-cost-warning', key: 'external' }, t('dialog.external', { count: externalCount })))
        if (loadingCount > 0) warnings.push(h('div', { className: 'dsh-cost-note dsh-cost-warning', key: 'loading' }, t('dialog.loading', { count: loadingCount })))

        panel = ReactDOM.createPortal(
          h('div', {
            className: 'dsh-cost-panel',
            id: panelId,
            role: 'dialog',
            tabIndex: -1,
            'aria-label': t('dialog.title'),
            ref: panelRef,
            style: { '--dsh-cost-anchor': anchorName },
          },
          h('div', { className: 'dsh-cost-title' },
            h('span', { className: 'dsh-cost-title-label' }, h(CoinIcon), t('dialog.title')),
            h('span', { className: 'dsh-cost-title-value' }, '≈' + formatAmount(merged.cost.total))),
          h('div', { className: 'dsh-cost-rule', 'aria-hidden': true }),
          warnings,
          h('dl', { className: 'dsh-cost-details' }, rows),
          merged.models.length > 0 && h(React.Fragment, null,
            h('div', { className: 'dsh-cost-section' }, t('dialog.modelsTitle')),
            h('dl', { className: 'dsh-cost-details' },
              merged.models.map(model => {
                const nameParts = []
                if (model.provider) nameParts.push(model.provider)
                if (model.model) nameParts.push(model.model)
                const name = nameParts.length > 0 ? nameParts.join(' / ') : t('dialog.unknownModel')
                const value = model.priced
                  ? t('dialog.tokenAmount', { tokens: formatTokens(model.tokens.total), cost: formatAmount(model.cost) })
                  : `${t('dialog.unpriced')} · ${formatTokens(model.tokens.total)} tok`
                return row(`model-${model.provider}-${model.model}`, name, value, 'dsh-cost-route', 'dsh-cost-route')
              }))),
          h('div', { className: 'dsh-cost-note' }, t('dialog.note1')),
          h('div', { className: 'dsh-cost-note' }, t('dialog.note2'))),
          document.body,
        )
      }

      return h(React.Fragment, null,
        h('style', null, STYLE),
        h('span', {
          className: 'dsh-cost-anchor',
          'data-composer-stat': 'conversation-cost',
          ref: rootRef,
          style: { '--dsh-cost-anchor': anchorName },
        },
        h('button', {
          type: 'button',
          className: 'dsh-cost-pill',
          ref: triggerRef,
          'aria-haspopup': 'dialog',
          'aria-expanded': open,
          'aria-controls': open ? panelId : undefined,
          'aria-label': title,
          title: open ? undefined : title,
          onClick: () => {
            setOpenSession(current => current === sessionId ? null : sessionId)
          },
        },
        h(CoinIcon),
        h('span', { className: 'dsh-cost-prefix' }, t('pill.label')),
        h('span', { className: 'dsh-cost-label' }, amountLabel),
        incomplete && h('span', { className: 'dsh-cost-mark', 'aria-hidden': true }, '*'))),
        panel)
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.session'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, de, fr, es, ru, pt }), 'conversation-cost: locale')
        const View = props => h(CostPill, { ...props, ctx })
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'conversation-cost',
          order: 2,
          locale: NS,
        }, View))
      },
    }
  },
})
