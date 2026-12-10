import type { NativeRouteProps } from "./registry";
import { SiteFooter, SiteHeader } from "../site/SiteChrome";
import ContactForm from "../site/ContactForm";
import { Md } from "../site/Md";
import { uiStringsFor } from "@/lib/ui-strings";

type Item = { title?: string; body?: string };

export default function ContactPage({ route, content, config }: NativeRouteProps) {
  const t = uiStringsFor(config.language);
  const sections = content.sections ?? [];
  // 表单在首屏；「可以写什么」「帮不了的事」按数组顺序排在表单下方，不再挤在首屏。
  const prose = sections.filter((s) => !s.items?.length || true);

  return (
    <>
      <SiteHeader config={config} activePath={route.path} />
      <main id="main" className="container">
        <article>
        <section className="page-head">
          <h1>{content.h1}</h1>
        </section>

        <div className="contact-grid">
          <div>
            <h2 className="form-heading">{t.contactHeading}</h2>
            <div className="form-card">
              <ContactForm strings={t} />
            </div>
          </div>

          <aside className="contact-aside">
            <figure className="tone">
              <img
                src="/images/contact-writing.jpg"
                alt="认真写信的人"
                loading="lazy"
              />
              <figcaption>
                {t.captionContact}
                <span className="credit">{t.creditContact}</span>
              </figcaption>
            </figure>
            <p>
              <a className="qlink" href="/">
                {t.quietToTable}
              </a>
            </p>
          </aside>
        </div>

        {prose.map((s) => (
          <section
            id={s.id}
            className={s.items?.length ? "write-about" : "cannot-help"}
            key={s.id}
          >
            <h2>{s.title}</h2>
            {s.body ? (
              <p className="section-lede">
                <Md text={s.body} />
              </p>
            ) : null}
            {s.items?.length ? (
              <div className="about-items">
                {(s.items as Item[]).map((item) => (
                  <div className="about-item" key={item.title}>
                    <h3>{item.title}</h3>
                    <p>
                      <Md text={item.body ?? ""} />
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
          </section>
        ))}
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
