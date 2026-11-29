import type { NativeRouteProps } from "./registry";
import ValuationTable from "./ValuationTable";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Md } from "../site/Md";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageTable } from "@/lib/content";

// Home: the valuation table is the product. The first screen is the hero line
// with its datemark, the data-date strip, and the tool card itself; the two
// sections below (how to read, where the data comes from) come from the frozen
// copy in their own order, each with the picture that belongs to it.

const FIGURES: Record<string, { src: string; alt: string; captionKey: "captionHowto" | "captionSource"; creditKey: "creditHowto" | "creditSource"; tone: boolean }> = {
  "how-to-read": { src: "/images/howto-newspaper.jpg", alt: "摊开的报纸财经版旁边放着一支笔，是每周核对数字前的普通桌面", captionKey: "captionHowto", creditKey: "creditHowto", tone: true },
  "data-source": { src: "/images/source-calculator.jpg", alt: "桌面上的计算器和纸面记录，数字抄录后要再核一遍", captionKey: "captionSource", creditKey: "creditSource", tone: false },
};

function cnhkDates(table: PageTable): { cn: string; hk: string } {
  const cn: string[] = [];
  const hk: string[] = [];
  for (const row of table.rows ?? []) {
    const date = row.recordKey?.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ?? "";
    if (!date) continue;
    const code = row.recordKey?.replace(/-\d{4}-\d{2}-\d{2}$/, "") ?? "";
    (code === "hsi" || code === "hstech" ? hk : cn).push(date);
  }
  cn.sort();
  hk.sort();
  return { cn: cn[cn.length - 1] ?? "—", hk: hk[hk.length - 1] ?? "—" };
}

function markDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${Number(m[2])}月${Number(m[3])}日` : iso;
}

export default function HomePage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const heroText = content.heroText ?? "";
  const ledeEnd = heroText.indexOf("。") + 1;
  const ledeFirst = ledeEnd > 0 ? heroText.slice(0, ledeEnd) : heroText;
  const ledeRest = ledeEnd > 0 ? heroText.slice(ledeEnd) : "";
  const sections = content.sections ?? [];
  const toolSection = sections.find((s) => s.id === "valuation-table");
  const below = sections.filter((s) => s.id !== "valuation-table");
  const table: PageTable = (toolSection as unknown as { table?: PageTable } | undefined)?.table ?? { columns: [], rows: [] };
  const { cn } = cnhkDates(table);
  const bodyText = (text?: string) =>
    (text ?? "").split(/\n\n+/).map((para, i) => (
      <p key={i}>
        <Md text={para} />
      </p>
    ));

  return (
    <>
      <SiteHeader config={config} activePath={route.path} />
      <main id="main" className="container">
        <section className="hero">
          <div className="hero-row">
            <h1>{content.h1}</h1>
            <p className="datemark">
              <span className="t">{t.datemarkTop}</span>
              <span className="d">{markDate(cn)}</span>
            </p>
          </div>
          <p className="lede">
            <Md text={ledeFirst} />
          </p>
        </section>

        {toolSection && (
          <ValuationTable table={table} title={toolSection.title ?? ""} strings={t} />
        )}

        {toolSection?.body ? (
          <p className="tablenote tool-body">
            <Md text={toolSection.body} />
          </p>
        ) : null}
        <div className="strip" role="list">
          <span role="listitem">{t.stripWeekly}</span>
          <span role="listitem"><b>{t.stripMethodology}</b> {t.stripMethodValue}</span>
          <span role="listitem">{t.stripDualSource}</span>
          <span role="listitem">{t.psMissingNote}</span>
          <span role="listitem">{t.favLocalNote}</span>
          <span role="listitem">专业版权益：分位提醒 10 条 · 数据导出 CSV 每月 30 次 · 每周估值周报邮件</span>
        </div>

        <div className="tool-ctas">
          {(content.ctas ?? []).map((cta) => (
            <a key={cta.href} className="qlink" href={cta.href}>
              {cta.label}
            </a>
          ))}
        </div>
        {ledeRest ? (
          <p className="hero-rest">
            <Md text={ledeRest} />
          </p>
        ) : null}

        <div className="below">
          {below.map((section) => {
            const fig = FIGURES[section.id];
            return (
              <section key={section.id} id={section.id} className="below-col">
                <h2>{section.title}</h2>
                {bodyText(section.body)}
                {section.items?.length ? (
                  <div className="items-grid">
                    {section.items.map((item) => (
                      <div className="item" key={item.title}>
                        <h3>{item.title}</h3>
                        <p>
                          <Md text={item.body} />
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
                {fig && (
                  <figure className={fig.tone ? "tone" : undefined}>
                    <img src={fig.src} alt={fig.alt} loading="lazy" />
                    <figcaption>
                      {t[fig.captionKey]}
                      <span className="credit">{t[fig.creditKey]}</span>
                    </figcaption>
                  </figure>
                )}
              </section>
            );
          })}
        </div>

        {content.faq?.length ? (
          <section className="home-faq" id="faq">
            <h2>{t.docFaqHeading}</h2>
            <div className="faq">
              <dl>
                {content.faq.map((q) => (
                  <div key={q.question}>
                    <dt>{q.question}</dt>
                    <dd>
                      <Md text={q.answer} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        ) : null}

        <figure className="wide">
          <img src="/images/archive-notebook.jpg" alt="书架上一册册排列整齐的笔记本，更新记录按周归档" loading="lazy" />
          <figcaption>
            {t.captionArchive}
            <span className="credit">{t.creditArchive}</span>
          </figcaption>
        </figure>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
