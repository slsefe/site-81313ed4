import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import { Md } from "../site/Md";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageTable } from "@/lib/content";

// Content pages (指数一览 / 方法 / 定投指南 / 关于 / 更新日志) share one document
// renderer: the quiet reading column, one h2 per section, optional item grids
// and one data table (table.val, the same classes the home tool uses), then
// the FAQ and the way back into the tool. The copy renders verbatim from
// content/*.json.
function DocTable({ table }: { table: PageTable }) {
  const columns = table.columns ?? [];
  return (
    <>
      {table.caption ? (
        <p className="tablenote">
          <Md text={table.caption} />
        </p>
      ) : null}
      <table className="val">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {(table.rows ?? []).map((row) => (
            <tr key={row.cells[0]} className="data-row">
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  className={i === 0 ? "idx-td" : undefined}
                  data-label={columns[i]}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.lastCheckedAt ? (
        <p className="tablenote">
          最后更新：
          <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt.slice(0, 10)}</time>
        </p>
      ) : null}
    </>
  );
}

export default function GuideDoc({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const faqs = content.faq ?? [];
  const ctas = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={config} activePath={route.path} />
      <main id="main" className="container">
        <article className="doc">
          <h1>{content.h1}</h1>
          {content.heroText ? (
            <p className="doc-hero">
              <Md text={content.heroText} />
            </p>
          ) : null}
          {(content.sections ?? []).map((section) => (
            <section key={section.id} id={section.id}>
              <h2>{section.title}</h2>
              {(section.body ?? "")
                .split(/\n\n+/)
                .map((para, i) => (
                  <p key={i}>
                    <Md text={para} />
                  </p>
                ))}
              {section.items?.length ? (
                <div className="faq doc-items">
                  <dl>
                    {section.items.map((item) => (
                      <div key={item.title} id={item.id}>
                        <dt>{item.title}</dt>
                        <dd>
                          <Md text={item.body} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
              {section.table ? <DocTable table={section.table} /> : null}
            </section>
          ))}
          {faqs.length > 0 && (
            <section className="faq">
              <h2>{t.docFaqHeading}</h2>
              <dl>
                {faqs.map((item) => (
                  <div key={item.question}>
                    <dt>{item.question}</dt>
                    <dd>
                      <Md text={item.answer ?? ""} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
          {ctas.length > 0 ? (
            <div className="doc-cta">
              {ctas.map((cta) => (
                <a key={cta.href} className="qlink" href={cta.href}>
                  {cta.label}
                </a>
              ))}
            </div>
          ) : (
            <p className="doc-back">
              <a className="qlink" href="/">
                {t.docBack}
              </a>
            </p>
          )}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
