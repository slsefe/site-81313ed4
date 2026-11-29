import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import PricingCards, { type PlanCard } from "../site/PricingCards";
import PlanTryStrip from "../site/PlanTryStrip";
import { Md } from "../site/Md";
import { uiStringsFor } from "@/lib/ui-strings";

type Item = { title?: string; body?: string };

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

  const cards: PlanCard[] = [
    {
      key: "free",
      name: items[0]?.title ?? "免费版",
      body: items[0]?.body ?? "",
      price: t.priceFree,
      unit: "",
      sub: t.priceFreeSub,
      save: "",
      badge: null,
      billing: "both",
      ctaLabel: ctas[0]?.label ?? t.quietCtaTable,
      checkout: false,
    },
    {
      key: "pro",
      name: items[1]?.title ?? "专业版",
      body: items[1]?.body ?? "",
      price: t.pricePro,
      unit: t.unitPerMonth,
      sub: "",
      save: "",
      badge: t.planBadge,
      billing: "month",
      ctaLabel: ctas[1]?.label ?? "",
      checkout: true,
    },
    {
      key: "proYearly",
      name: items[2]?.title ?? "专业版（年付）",
      body: items[2]?.body ?? "",
      price: t.priceProYearly,
      unit: t.unitPerMonth,
      sub: t.yearlyBillingNote,
      save: t.saveNote,
      badge: null,
      billing: "year",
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
          <PlanTryStrip strings={t} />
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
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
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
