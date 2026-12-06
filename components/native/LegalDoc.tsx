import type { NativeRouteProps } from "./registry.tsx";
import { SiteFooter, SiteHeader } from "../site/SiteChrome.tsx";
import { Md } from "../site/Md.tsx";
import { uiStringsFor } from "@/lib/ui-strings";

// Legal pages (privacy / terms / disclaimer) share one document renderer:
// a quiet reading column, one h2 per clause, optional FAQ, then the way back
// to the tool. The copy itself renders verbatim from content/*.json.
export default function LegalDoc({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const faqs = (content as unknown as { faq?: Array<{ question?: string; answer?: string }> }).faq ?? [];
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
              {(section.body ?? "").split(/\n\n+/).map((para, i) => (
                <p key={i}>
                  <Md text={para} />
                </p>
              ))}
            </section>
          ))}
          {faqs.length > 0 && (
            <section className="faq">
              <h2>{t.docFaqHeading}</h2>
              <dl>
                {faqs.map((item, i) => (
                  <div key={i}>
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
              {ctas.map((cta) =>
                cta.primary ? (
                  <a key={cta.href} className="btn" href={cta.href}>
                    {cta.label}
                  </a>
                ) : (
                  <a key={cta.href} className="qlink" href={cta.href}>
                    {cta.label}
                  </a>
                ),
              )}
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
