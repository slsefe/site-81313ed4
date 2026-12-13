"use client";
import { useEffect, useState } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import { trackEvent } from "@/lib/track";
import RealStatsLine from "@/components/site/RealStatsLine";
import { Md } from "@/components/site/Md";

export type PlanCard = {
  key: string; // "free" | "pro" | "proYearly"
  name: string;
  body: string;
  price: string; // the pricing contract's display amounts: "$0" | "$2.80" | "$2.32"
  unit: string; // "" | "/月" | "/年"
  features?: string[];
  sub: string; // line under the price
  save: string; // the share saved against the monthly plan
  badge: string | null;
  billing: "both" | "month" | "year";
  ctaLabel: string;
  ctaHref?: string; // non-checkout cards only (免费卡的静默链接); default "/"
  checkout: boolean; // true when this cta is a checkout action
};

export default function PricingCards({
  strings: t,
  cards,
  defaultBilling,
}: {
  strings: UiStrings;
  cards: PlanCard[];
  defaultBilling: "month" | "year";
}) {
  const [billing, setBilling] = useState<"month" | "year">(defaultBilling);
  // Funnel step「看到付费卡」(orq_ra3sgzp1p1): the pricing offer was rendered
  // for this visitor — measured, not assumed.
  useEffect(() => {
    trackEvent("pricing-card-seen", { billing: defaultBilling });
  }, [defaultBilling]);
  return (
    <div>
      <div className="billing" role="group" aria-label={t.billingLabel}>
        <button
          type="button"
          className="seg-btn"
          aria-pressed={billing === "month"}
          onClick={() => setBilling("month")}
        >
          {t.billingMonthly}
        </button>
        <button
          type="button"
          className="seg-btn"
          aria-pressed={billing === "year"}
          onClick={() => setBilling("year")}
        >
          {t.billingAnnual}
        </button>
      </div>
      <div className="plans">
        {cards.map((c) => {
          const featured = c.billing !== "both" && c.billing === billing;
          return (
            <div
              key={c.key}
              className={`plan${c.key === "pro" ? " is-pro" : ""}${featured ? " plan-featured" : ""}`}
            >
              <div className="plan-name">
                {c.name}
                {c.badge ? `（${c.badge}）` : ""}
              </div>
              <div className="plan-price">
                <span className="price-big">{c.price}</span>
                {c.unit ? <span className="price-unit">{c.unit}</span> : null}
              </div>
              {c.sub ? <div className="price-sub">{c.sub}</div> : null}
              {c.save ? <div className="price-save">{c.save}</div> : null}
              {c.features && c.features.length > 0 ? (
                <ul className="plan-features">
                  {c.features.map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              ) : null}
              {c.checkout ? (
                <div className="plan-status">
                  <span className="plan-cta-label">{c.ctaLabel}</span>
                  <p>{c.key === "proYearly" ? t.checkoutPendingYearly : t.checkoutPending}</p>
                  <a className="qlink" href="/contact/">
                    {t.checkoutPendingCta}
                  </a>
                </div>
              ) : (
                <a className="btn plan-btn" href={c.ctaHref ?? "/"}>
                  {c.ctaLabel}
                </a>
              )}
            </div>
          );
        })}
      </div>
      {/* 契约说明文字（每档一句）不放回 1/3 宽的卡片列：说明是阅读文字，
          全宽排才有 45–90 字的行长（post-launch finding 2）。 */}
      {cards.some((c) => c.body) ? (
        <div className="plan-descs">
          {cards.map((c) =>
            c.body ? (
              <div key={c.key}>
                <div className="plan-name">{c.name}</div>
                <p className="plan-desc">
                  <Md text={c.body} />
                </p>
              </div>
            ) : null
          )}
        </div>
      ) : null}
      <p className="paynote">
        {t.payAlipayNote}{" "}
        <a className="qlink" href="#faq">
          {t.refundLinkText}
        </a>
      </p>
      <RealStatsLine strings={t} />
    </div>
  );
}
