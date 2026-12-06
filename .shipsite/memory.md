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
- 2026-11-29 · 第一版不用每日估值链路：站长每周人工核验一次、以静态快照发布，数据日印在页面；全部时间窗免登录；收藏免登录本地保存；定价页三档明价但结账在支付通道接入前占位不收款。 — why: daily-valuation-pipeline 未实测须14天试运行（站长决策记录）；竞品把长窗口锁登录、锁功能不给价格（T9/T17/P6 调研结论），反向设计即本站赢面。 (from run_e61e22ae-4d5-design)

## Open issues
_(none yet)_

## Lessons
- 2026-11-29 · 本站控件边线色 #d9ded8 对白底仅 1.3:1，必须用 #9aa8a0（--line-strong）；时间窗 pill 按下态要加深（#0a5748）而不是变浅。 — why: render_draft 实测：搜索框边线对比 1.3:1、选中/按下态与静止同色被 controls:states 判 blocking；这是工具站的通病。 (from run_e61e22ae-4d5-design)
