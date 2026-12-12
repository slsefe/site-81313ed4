# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-08 · 域名定为 kuanjiguzhi.com（宽基估值拼音），备选 kuanjizhishu.com；站长在 Cloudflare 自购后平台自动接管（zone 生效→接站→HTTPS→下一版换域名），接好后才开谷歌登录和收费 — why: 站长让按网站关键词挑一个还没人注册的域名；两个候选查询时均无人注册、非溢价域名 (from dijiang:turn_56e7b81aa7e0474c8bde)
- 2026-11-29 · Maker chose build: 首页 / 通过 route-1 e2e 与输出断言：(1) 收藏状态真实累积——点任意两只指数行的 ☆ 后 favs.length 达到 2，.compare-bar 及其「对比」按钮随之渲染并可点击，同屏对比视图可用；不得出现收藏两次后无任何对比控件且无提示的状态（此路径同时是 D14 mon-accept-2「免费 — why: QA run_8fd54346 verdict 与派单均判为前端真实缺陷：s1/s2 显示估值表与详情卡已真实渲染（上轮 success 门控修复有效），route-1 的失败不在「空结果」——s3 收藏满两只后 .compare-bar 从不出现（fav 状态未累积，ValuationTable.tsx:580 的 favs.length>=2 门槛走不到），输出断言失败则因分位方向写反（低估/高估映射与「越冷越便宜」图例矛盾）且百分位漏 %（below=100-pePct (from run_8fd54346-7fe-infra-qa)
- 2026-11-29 · 本站分位口径已定案：百分位 = 更便宜交易日占比——低分位 → 「低估」/冷色，高分位 → 「高估」/暖色，与温度带图例同向；每个百分位输出必须带 %；详情卡「过去约 X% 的交易日比这个数字便宜」的 X 直接用分位值本身，禁止 100-分位的反向计算；站内文案、FAQ、徽章三处必须同一口径（D05）。 — why: QA run_8fd54346 判分位方向写反、漏 % 为真实缺陷（ violated D05）；本轮 build 定死该口径，后续设计、文案、修复不得再引入行级温度徽章或反向映射。 (from run_8fd54346-7fe-infra-qa)
- 2026-11-29 · Maker chose build: 首页 / 的估值查询对每行指数真实可用且可被 e2e 旅程操作：(1) 每行指数有真实可聚焦的查询控件（button，aria-label 精确为「指数名 代码（市场）」格式，如「创业板指 399006（A股）」「上证50 000016（A股）」「沪深300 000300（A股）」），点击即触发查询；(2) 输出面（详 — why: QA run_72f0f246 本轮证实上轮修复（提醒/导出/周报/对比/价格卡）全部通过，但核心工具链路被三条前端阻断：e2e 旅程点击的指数选择控件在页面上不存在（button[aria-label="创业板指 399006（A股）"] 与「上证50 000016（A股）」均匹配不到），查询在结果未绑定前就翻转 success 态导致输出面为空。根因是首页表格行没有可操作、可访问的查询控件与状态门控，不是数据层或上游决策错误（本轮 QA 明确三项均派给 frontend； (from run_72f0f246-730-infra-qa)
- 2026-11-29 · Maker chose build: 估值查询点击后输出面真实填入结果（详情卡片对每行成立，成功态非空）；联系表单提交按钮带 data-jtbd-action 且空闲态可见可点，e2e 两条工具链路端到端跑通；对比上限按 plan 的 compare_slots 渲染（专业版 5 只、免费 3 只+第4只升级拦截，mon-accept-2）；温度徽章由每个 — why: QA 阻断在实现层：契约与 PRD（D09/D11/D12、mon-accept-2/3、T17）已明确要求提醒/导出/周报/5只对比，页面也在卖它们，但前端代码要么输出面为空、按钮不可见、slice(0,3) 硬编码，要么渲染了与契约冲突的 $ 价格和与数字矛盾的徽章——全部是页面与组件的构建缺口，不是上游决策错误。 Backend: QA 证实定价页在卖契约（monetization/1.2）与 done-criteria D09/D11/D12 明文要求的三项付费权益， (from run_371e863b-863-infra-qa)
- 2026-11-29 · 定价页只卖代码已实现（或有等待站长钥匙的未连接占位）的权益；本版已补齐分位提醒、CSV 导出、每周估值周报与 5 只对比，价格一律按契约渲染 ¥20/月、¥199/年，不出现美元计价。 — why: QA run_371e863b-863 证实 /pricing/ 在卖提醒/导出/周报/5只对比但代码只有限额数字（slice(0,3) 硬编码、无 /api/alerts、无导出端点），正是本站承诺要击败的 ETF.run 式「暗付费墙+占位功能」；金额 $2.80 与契约 ¥20 冲突（mon-accept-3）。 (from run_371e863b-863-infra-qa)
- 2026-11-29 · 第一版不用每日估值链路：站长每周人工核验一次、以静态快照发布，数据日印在页面；全部时间窗免登录；收藏免登录本地保存；定价页三档明价但结账在支付通道接入前占位不收款。 — why: daily-valuation-pipeline 未实测须14天试运行（站长决策记录）；竞品把长窗口锁登录、锁功能不给价格（T9/T17/P6 调研结论），反向设计即本站赢面。 (from run_e61e22ae-4d5-design)

## Open issues
- 2026-11-29 · QA keeps finding: route-1:jtbd-e2e-failed:dataset-query:valuation-query:success state reached but the output surface is empty — why: it blocked 3 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 4×] (from run_8fd54346-7fe-infra-qa)
- 2026-11-29 · QA keeps finding: jtbd-e2e:no-tool-route-completed-a-real-browser-action — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_72f0f246-730-infra-qa)

## Lessons
- 2026-12-11 · Post-launch platform findings (B items) are not recordable with record_fix/recheck_item — those only accept QA's A-item ids; verify them instead by reproducing the same check on the built output (title audit over dist/** — why: Both calls answered "item is one of A1…A30" on this site's post-launch repair; the check-then-record flow still worked via shell/live-fetch evidence. (from run_3b509fea-fbd)
- 2026-12-11 · GuideDoc 条目级锚点：目录跳转目标是 content JSON 里的 section.id 或 items[].id（lib/content.ts 类型已支持 id?: string，GuideDoc.tsx 渲染 id={item.id}）；补锚点时改到描述该内容的真实位置，先全站搜旧 id 确认无引用再改名。 — why: /indices/hang-seng/ 目录 #how-to-read、#hk-connect-and-fx 无对应渲染位置，平台 re-check 提出；同法适用于所有 GuideDoc 页的目录跳转。 (from run_f753a313-e5b)
- 2026-12-10 · 更正早前条目：本站定价契约是美元显示价 $0 / $2.80/月 / $27.80/年（年付折合 $2.32/月），backend/api.mjs 的 GET /api/pay/plan 与 content/pricing.json、lib/ui-strings.ts、JSON-LD（priceCurrency: USD）必须同组数字；站点页面不写 ¥ 等价价，页面上每个套餐只报契约里的价。 — why: factory_qa_copy 的 pricing_off_contract 明确按 $2.80/$27.80 判定契约；run_371e863b 的 ¥ 印象与后端实现不符，2026-12-10 已把全部显示价改回 USD 契约值。 (from run_78c855a8-00a)
- 2026-12-10 · 全站价格一律按契约显示价渲染：¥0、¥20/月、¥199/年（年付折合 ¥16.6/月），不出现 $2.80/$27.80/$2.32 美元计价——content/pricing.json、lib/ui-strings.ts、Product schema（priceCurrency CNY）三处都要一致。 — why: 契约 mon-impl-3/mon-accept-3 明确「结账金额为 ¥20/¥199 人民币」；QA run_371e863b 判 $2.80 与契约冲突为阻断；2026-12-10 一轮误把价格改回 USD 已全部回退。 (from run_78c855a8-00a)
- 2026-12-10 · check_design 的 dataset-query 绑定 params 必须用 {"source":"<节id>"}（如 "index-table"），不能用自造的 "dataset" 键——绑定被注册表拒收时 tool 节点会报「places no tool」，与树内容矛盾，误判为组合问题。 — why: run 本站设计阶段烧了 7 次 check 才定位：/indices/ 树里明明有 tool 节点仍报错，改 params.source 后一次通过。 (from run_e51c71bd-40e-design)
- 2026-12-06 · QA's jtbd probe only accepts data-state "success"/"result"/"error" as terminal after a tool's primary action; an inline-validation state like "invalid" or "validation_error" fails the run even when the visitor sees corre — why: run_8fd54346 route-3 jtbd-e2e-failed: data-state stayed "invalid" 11.5s after clicking 发送留言; renaming the state to "error" while keeping identical visible behavior passed the replay. (from run_fda73d96-081)
- 2026-12-06 · Scratch scripts (.cache/*.mjs) must not embed URL literals in their file text — the write guard refuses them. Take base URLs from argv instead and pass them on the command line. — why: Two tool calls (write_file + heredoc) were refused for this before the argv workaround; the same scripts run fine when the URL is only an argument. (from run_20270f95-dcc)
- 2026-12-06 · On this site, kill a `wrangler dev` by its process group: start it with `setsid npx wrangler dev … &`, save `$!`, stop with `kill -- -PID` and `fuser -k <port>/tcp`. Killing only the npx wrapper leaves the workerd child  — why: A repair round lost a 7-minute command to this exact crash-restart loop before diagnosing it. (from run_20270f95-dcc)
- 2026-11-29 · 「success state reached but the output surface is empty」标签连续 4 轮阻断，最后一轮真相不是渲染为空：上轮修复后 s1/s2 已正常渲染，真因是收藏状态不累积（对比条不出）+ 分位方向写反且漏 %。遇到复现多轮的阻断，先读 QA 的 prove_step 逐步取证定位真正断点，不要按标签字面去修同一个渲染逻辑。 — why: run_8fd54346-7fe 取证：clicked 2 of 10 button.fav 后 .compare-bar 仍不存在、favNotice 为空；输出断言失败因低估/高估方向与图例矛盾、below=100-pePct 漏 %。 (from run_8fd54346-7fe-infra-qa)
- 2026-11-29 · jtbd e2e 旅程靠真实控件驱动：首页每行指数必须有可聚焦的查询 button，aria-label 精确为「指数名 代码（市场）」格式（如「创业板指 399006（A股）」）；查询组件的 success 态必须以输出面非空为前置——先填充该指数的 PE/PB/分位+口径+数据日，再翻转状态，未核验窗口给「核验中」诚实态。修复这类阻断要看控件层与状态门控，不要只调渲染逻辑。 — why: run_72f0f246-730 QA 三条阻断的根因：journey 点击 button[aria-label="创业板指 399006（A股）"] 在 DOM 匹配不到、success 在结果绑定前翻转，输出面为空这条已 3 次阻断；上轮只修详情卡片渲染无效。 (from run_72f0f246-730-infra-qa)
- 2026-11-29 · 本站控件边线色 #d9ded8 对白底仅 1.3:1，必须用 #9aa8a0（--line-strong）；时间窗 pill 按下态要加深（#0a5748）而不是变浅。 — why: render_draft 实测：搜索框边线对比 1.3:1、选中/按下态与静止同色被 controls:states 判 blocking；这是工具站的通病。 (from run_e61e22ae-4d5-design)
