import type { NativeRouteProps } from "./registry.tsx";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import PricingCards, { type PlanCard } from "../site/PricingCards.tsx";
import { Md } from "../site/Md.tsx";
import { uiStringsFor } from "@/lib/ui-strings";
import { normalizeContractText } from "../site/contract-text.ts";

type Item = { title?: string; body?: string };

// 计划权益按契约逐字呈现（monetization/1.2、mon-impl-1）：提醒/导出/周报。
const FREE_FEATURES = ["10 只宽基指数全部估值与近10年百分位", "本地自选收藏", "对比 3 只"];
const PRO_FEATURES = ["分位提醒 10 条", "数据导出 CSV 每月 30 次", "每周估值周报邮件", "自选收藏 50 只", "对比最多 5 只"];

export default function PricingPage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  const plans = sections.find((s) => s.id === "plans");
  const comparison = sections.find((s) => s.id === "comparison");
  const faqSection = sections.find((s) => s.id === "faq");
  const faqs =
    (content as unknown as { faq?: Array<{ question?: string; answer?: string }> }).faq ?? [];
  const items = (plans?.items ?? []) as Item[];
  const ctas = content.ctas ?? [];

  // 价格按契约渲染（monetization/1.2 price_usd）：免费版 $0、专业版 $2.80/月、
  // 年付 $27.80/年（年付卡大字为折合月价 $2.32/月，旁边标「按 $27.80/年 付款」
  // 与「约省 17%」）。金额读字符串目录（priceFree/pricePro/priceProYearly/
  // yearlyBillingNote/saveNote），页面、目录与 /api/pay/plan 同一组数字。
  const cards: PlanCard[] = [
    {
      key: "free",
      name: items[0]?.title ?? "免费版",
      body: normalizeContractText(items[0]?.body ?? ""),
      price: t.priceFree,
      unit: t.priceFreeUnit,
      sub: t.priceFreeSub,
      save: "",
      badge: null,
      billing: "both",
      features: FREE_FEATURES,
      ctaLabel: ctas[0]?.label ?? t.quietCtaTable,
      checkout: false,
    },
    {
      key: "pro",
      name: items[1]?.title ?? "专业版",
      body: normalizeContractText(items[1]?.body ?? ""),
      price: t.pricePro,
      unit: t.unitPerMonth,
      sub: "",
      save: "",
      badge: t.planBadge,
      billing: "month",
      features: PRO_FEATURES,
      ctaLabel: ctas[1]?.label ?? "",
      checkout: true,
    },
    {
      key: "proYearly",
      name: items[2]?.title ?? "专业版（年付）",
      body: normalizeContractText(items[2]?.body ?? ""),
      price: t.priceProYearly,
      unit: t.unitPerMonth,
      sub: t.yearlyBillingNote,
      save: t.saveNote,
      badge: null,
      billing: "year",
      // 年付卡不再逐条重复月付权益（内容查重）：对照表与月付卡已逐项列出，
      // 这里只保留「与月付内容相同」的一句话说明。
      features: [],
      ctaLabel: ctas[2]?.label ?? "",
      checkout: true,
    },
  ];

  const table = comparison?.table;

  return (
    <>
      <SiteHeader config={config} activePath={route.path} />
      <main id="main" className="container">
        <section className="page-head">
          <h1>{content.h1}</h1>
          {content.heroText ? (
            <p className="page-lede">
              <Md text={content.heroText} />
            </p>
          ) : null}
        </section>

        <section className="pricing-section" id="plans">
          <h2>{plans?.title}</h2>
          {plans?.body ? (
            <p className="section-lede">
              <Md text={plans.body} />
            </p>
          ) : null}
          <PricingCards strings={t} cards={cards} defaultBilling="month" />
        </section>

        <section className="pricing-section" id="comparison">
          <h2>{comparison?.title}</h2>
          {comparison?.body ? (
            <p className="section-lede">
              <Md text={comparison.body} />
            </p>
          ) : null}
          {table ? (
            <div className="compare">
              <table className="compare-table">
                <caption className="sr-only">{table.caption}</caption>
                <thead>
                  <tr>
                    {table.columns.map((col) => (
                      <th key={col} scope="col">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.map((row) => (
                    <tr key={row.recordKey ?? row.cells[0]}>
                      <th scope="row">{row.cells[0]}</th>
                      {row.cells.slice(1).map((cell, i) => (
                        <td key={i} data-label={table.columns[i + 1]}>
                          {normalizeContractText(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {/* 周报权益是代码侧的契约行：仅当对照表恰为三列（权益/免费/专业）时追加。 */}
                  {table.columns.length === 3 ? (
                    <tr>
                      <th scope="row">每周估值周报邮件</th>
                      <td data-label={table.columns[1]}>—</td>
                      <td data-label={table.columns[2]}>✓ 每周核验后发送</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
              {table.lastCheckedAt ? (
                <p className="tablenote">
                  {t.compareChecked}{" "}
                  <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
                </p>
              ) : null}
            </div>
          ) : null}
        </section>

        <section className="pricing-section" id="faq">
          <h2>{faqSection?.title}</h2>
          {faqSection?.body ? (
            <p className="section-lede">
              <Md text={faqSection.body} />
            </p>
          ) : null}
          <dl className="faq">
            {faqs.map((f, i) => (
              <div key={i}>
                <dt>{f.question}</dt>
                <dd>
                  <Md text={f.answer ?? ""} />
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
