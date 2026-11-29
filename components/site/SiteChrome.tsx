"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

export type ChromeProps = { config: SiteConfig; activePath?: string; currentPath?: string };

// The site's own header and footer. The header carries the brand mark, the
// nav (config.nav, aria-current on the active page via usePathname), the
// dark-mode toggle (T15); on a phone the nav drops to one short scrollable
// row. The footer renders config.footerGroups and config.footerNote so every
// published page is reachable.
export function SiteHeader({ config, activePath, currentPath }: ChromeProps) {
  const t = uiStringsFor(config.language);
  // aria-current follows the real URL (usePathname), so no page has to pass
  // the path in; currentPath and activePath stay as optional fallbacks for
  // callers rendered outside the app router, where the hook has no router to
  // read and the props decide instead. Trailing slashes are normalised on
  // both sides.
  let pathname: string | null = null;
  try {
    pathname = usePathname();
  } catch {
    // no app router mounted (contract render, tests): props still work
  }
  const pathOf = (p: string) => (p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p);
  const here = pathOf(currentPath ?? pathname ?? activePath ?? "/");
  const navLinks = [...(config.nav ?? [])];
  if (!navLinks.some((link) => link.href === "/contact/")) {
    navLinks.push({ label: t.navContact, href: "/contact/" });
  }
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const root = document.documentElement;
    const saved = window.localStorage.getItem("bfzs.theme");
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    if (saved === "dark" || saved === "light") {
      root.dataset.theme = saved;
      setTheme(saved);
    } else {
      setTheme(media.matches ? "dark" : "light");
    }
    const onMedia = (event: MediaQueryListEvent) => {
      if (!root.dataset.theme) setTheme(event.matches ? "dark" : "light");
    };
    media.addEventListener("change", onMedia);
    return () => media.removeEventListener("change", onMedia);
  }, []);

  function toggleTheme() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = next;
    window.localStorage.setItem("bfzs.theme", next);
    setTheme(next);
  }

  return (
    <header className="site-head">
      <a className="skip-link" href="#main">
        {t.skipToContent}
      </a>
      <div className="container bar">
        <a className="brand" href="/">
          {config.brandLogo ? <img className="brand-logo" src={config.brandLogo} alt="" /> : null}
          <span>{config.brandName}</span>
        </a>
        <nav className="navlinks" aria-label="主导航">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} aria-current={here === pathOf(link.href) ? "page" : undefined}>
              {link.label}
            </a>
          ))}
        </nav>
        <div className="actions">
          <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? t.themeToLight : t.themeToDark}>
            {theme === "dark" ? t.themeLightShort : t.themeDarkShort}
          </button>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  const t = uiStringsFor(config.language);
  const year = new Date().getFullYear();
  const groups = config.footerGroups ?? [];
  return (
    <footer className="site-foot">
      <div className="container">
        <div className="cols">
          <div className="foot-brand">
            <h3>{config.brandName}</h3>
            <p>{t.footerTagline}</p>
          </div>
          {groups.map((group) => (
            <div key={group.title}>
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
        {config.footerNote ? <p className="footnote">{config.footerNote}</p> : null}
        <p className="footnote" style={{ borderTop: "none", paddingTop: 0 }}>
          © {t.footerCopyright} {year} {config.brandName}
        </p>
      </div>
    </footer>
  );
}

// The whole chrome as one component: callers that mount the site's own shell
// render <SiteChrome config={config}> around the page, and it is also the
// module's default export so either import style compiles.
export function SiteChrome({
  config,
  activePath,
  currentPath,
  children,
  showFooter = true,
}: ChromeProps & { children?: ReactNode; showFooter?: boolean }) {
  return (
    <>
      <SiteHeader config={config} activePath={activePath} currentPath={currentPath} />
      {children}
      {showFooter ? <SiteFooter config={config} /> : null}
    </>
  );
}

export default SiteChrome;
