"use client";

import { Fragment, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { languageSwitcherLinks, normalizeRoutePath, siteConfig, type SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { PageViewBeacon } from "./PageViewBeacon";
import { AnalyticsTags } from "./AnalyticsTags";

// The site's chrome: header and footer only — no route registration here, and
// no auth or checkout controls anywhere (the site launches free-first).
//
// The header frames the working object: the square quantile-ruler brand mark
// (config.brandLogo) beside the site name on the left, the short nav strip
// (估值总表 / 价格 / 联系我们) after it, and no action buttons on the right.
// aria-current follows the live URL through usePathname; the optional
// currentPath / activePath props are fallbacks for renders outside the app
// router, where the hook has no router to read.

type HeaderProps = {
  config?: SiteConfig;
  locales?: unknown[];
  currentLocale?: string;
  currentPath?: string;
  activePath?: string;
};

export function SiteHeader({
  config = siteConfig,
  locales,
  currentLocale,
  currentPath,
  activePath,
}: HeaderProps = {}) {
  const t = uiStringsFor(config.language);
  // usePathname needs an app router; a bare render (contract check, tests)
  // has none, so the call is guarded and the props decide instead.
  let pathname: string | null = null;
  try {
    pathname = usePathname();
  } catch {
    pathname = null;
  }
  const here = normalizeRoutePath(pathname ?? currentPath ?? activePath ?? "/");
  const isHere = (href: string) => normalizeRoutePath(href) === here;
  // The primary strip: config.nav (already at most five destinations), plus
  // the way to reach the site owner when the contract does not list it.
  const navLinks = [...(config.nav ?? [])];
  if (!navLinks.some((link) => normalizeRoutePath(link.href) === "/contact/")) {
    navLinks.push({ label: t.navContact, href: "/contact/" });
  }

  return (
    <header className="site-head">
      {/* First-party analytics: one page_view per navigation, rendered by every
          page through this shared header. Renders nothing. */}
      <PageViewBeacon />
      {/* The owner's third-party analytics tags (GA4 today; Clarity/GTM/
          Cloudflare/Plausible when the owner adds them), production builds
          only — renders nothing (components/site/AnalyticsTags.tsx). */}
      <AnalyticsTags />
      {/* First focusable element of every page. The pressed-ink background
          keeps the white label at AA in the recipe's dark palette too. */}
      <a className="skip-link" href="#main" style={{ background: "var(--accent-deep)" }}>
        {t.skipToContent}
      </a>
      <div className="container bar">
        <a className="brand" href="/">
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" aria-hidden="true" width={32} height={32} />
          ) : null}
          <span>{config.brandName}</span>
        </a>
        {config.navGroups && config.navGroups.length > 0 ? (
          <div className="nav-groups">
            {config.navGroups.map((group) => (
              <details className="nav-group" key={group.label}>
                <summary>{group.label}</summary>
                <div className="nav-group-list">
                  {group.items.map((item) => (
                    <a key={item.href} href={item.href} aria-current={isHere(item.href) ? "page" : undefined}>
                      {item.label}
                    </a>
                  ))}
                </div>
              </details>
            ))}
          </div>
        ) : null}
        <nav className="navlinks" aria-label="主导航">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} aria-current={isHere(link.href) ? "page" : undefined}>
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config = siteConfig }: { config?: SiteConfig } = {}) {
  const t = uiStringsFor(config.language);
  let pathname: string | null = null;
  try {
    pathname = usePathname();
  } catch {
    pathname = null;
  }
  // Every language version of the page the visitor is on, built in this
  // site's own markup; empty on a single-language site, so nothing renders.
  const langs = languageSwitcherLinks(pathname ?? "/");
  const groups = config.footerGroups ?? [];
  const year = new Date().getFullYear();

  return (
    <footer className="site-foot">
      <div className="container">
        <div className="cols footer-groups">
          <div className="foot-brand">
            <h3>{config.brandName}</h3>
            <p>{t.footerTagline}</p>
          </div>
          {groups.map((group) => (
            <div className="footer-group" key={group.title}>
              <h3>{group.title}</h3>
              <ul>
                {group.links.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {langs.length > 0 ? (
          <p className="footnote foot-langs">
            {langs.map((lang, index) => (
              <Fragment key={lang.code}>
                {index > 0 ? <span aria-hidden="true"> · </span> : null}
                <a href={lang.href} hrefLang={lang.code} aria-current={lang.current ? "true" : undefined}>
                  {lang.label}
                </a>
              </Fragment>
            ))}
          </p>
        ) : null}
        {config.footerNote ? <p className="footnote">{config.footerNote}</p> : null}
        <p className="footnote" style={{ borderTop: "none", paddingTop: 0 }}>
          © {t.footerCopyright} {year} {config.brandName}
          {" · "}
          <a href="https://shipsite.ai">Shipsite</a>
        </p>
      </div>
    </footer>
  );
}

// The whole chrome as one component: callers that mount the site's own shell
// render <SiteChrome config={config}> around the page. It is also the module's
// default export, so either import style compiles.
export function SiteChrome({
  config,
  activePath,
  currentPath,
  children,
  showFooter = true,
}: HeaderProps & { children?: ReactNode; showFooter?: boolean }) {
  return (
    <>
      <SiteHeader config={config ?? siteConfig} activePath={activePath} currentPath={currentPath} />
      {children}
      {showFooter ? <SiteFooter config={config ?? siteConfig} /> : null}
    </>
  );
}

export default SiteChrome;
