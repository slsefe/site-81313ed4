"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { buildEnvironment } from "@/lib/site-config";

// Site-wide first-party analytics beacon.
//
// Every page of this site renders the shared chrome (SiteHeader), and the
// header mounts this component once per page: it records one page_view per
// navigation into the site's own site_events table through the first-party
// endpoint (POST /api/_site/events, backend/api.mjs handleEvents). Until this
// component existed, production visits were never recorded — the endpoint and
// table were there, nothing sent to them.
//
// - Fire-and-forget: the promise is never awaited and its failure is swallowed,
//   and the whole send sits in try/catch, so analytics can never surface an
//   error to the visitor or break a page.
// - keepalive so the request survives the page being left.
// - Never in a preview deployment: isPreviewDeployment() (lib/site-config)
//   inlines NEXT_PUBLIC_BUILD_ENV at build time, so preview and dev builds
//   record nothing and only the production compile beacons. That guard is also
//   what makes the literal environment "production" truthful.
// - path is location.pathname: what the visitor actually loaded.
// - Keyed on pathname so a client-side navigation records the next page too
//   (and the same pathname never records twice in one document).
//
// ValuationTable's own trackEvent calls (valuation-query-run, favorite-toggle,
// …) keep firing as before; this component is the page-level beacon only.

// One record per pathname per document: a double-mounted chrome (React
// strict-mode dev, or a page that renders the header twice) must not turn one
// visit into two rows. Module state lives for one document, so a full page
// load — which is how this static-export site navigates — always records.
const reportedPaths = new Set<string>();

export function PageViewBeacon() {
  // usePathname needs an app router; a bare render (contract check, tests)
  // has none, so the call is guarded — same pattern as SiteHeader.
  let pathname: string | null = null;
  try {
    pathname = usePathname();
  } catch {
    pathname = null;
  }

  useEffect(() => {
    // Every build records, labelled with the compile it came from: the
    // production build beacons environment "production", the preview and dev
    // builds "preview", so QA traffic never reads as a visit while the
    // "visit" funnel step is still proven by the checker on any build.
    if (reportedPaths.has(location.pathname)) return;
    reportedPaths.add(location.pathname);
    try {
      void fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: "page_view",
          environment: buildEnvironment(),
          path: location.pathname,
          props: {},
        }),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Analytics must never break the page.
    }
  }, [pathname]);

  return null;
}

export default PageViewBeacon;
