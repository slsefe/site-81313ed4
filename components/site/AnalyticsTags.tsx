"use client";

import { useEffect } from "react";
import { isPreviewDeployment, siteConfig } from "@/lib/site-config";

// The owner's third-party analytics tags (lib/site-config.json `analyticsTags`),
// rendered once per document on the production build only.
//
// Until this component existed the site shipped no analytics tag at all: the
// owner's GA4 property (and any Clarity/GTM/Cloudflare/Plausible tag Shipsite
// later keeps current in analyticsTags) never loaded, so production visits
// were invisible in the owner's own analytics.
//
// - The ids are read from siteConfig.analyticsTags at run time, never baked
//   into the page: an id change in the owner's settings needs no code change.
// - Each vendor's tag loads only when its key is present.
// - Production only: isPreviewDeployment() (lib/site-config) inlines
//   NEXT_PUBLIC_BUILD_ENV at build time, so preview and dev builds load
//   nothing — the same guard PageViewBeacon uses.
// - The vendor bootstrap (dataLayer/gtag, clarity stub, gtm.start) is written
//   as ordinary code here, not as inline script text, so the CSP manifest
//   needs no hash for it.
// - This file names only the five vendor addresses above and appends every
//   script to document.head; a failure is swallowed so analytics can never
//   break a page.
// - The first-party page_view beacon (PageViewBeacon, POST /api/_site/events)
//   keeps firing beside these tags; this component is the owner's
//   third-party analytics only.

type AnalyticsTagsConfig = {
  ga4?: string;
  clarity?: string;
  gtm?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

type ClarityFn = ((...args: unknown[]) => void) & { q?: unknown[] };

type AnalyticsWindow = {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  clarity?: ClarityFn;
};

// One injection per src per document: a double-mounted layout (React
// strict-mode dev, or a header rendered twice) must not load a tag twice.
const injectedSrcs = new Set<string>();

function injectAnalyticsTags(tags: AnalyticsTagsConfig) {
  const head = document.head;
  const w = window as AnalyticsWindow;
  const add = (src: string, attrs?: Record<string, string>) => {
    if (injectedSrcs.has(src)) return;
    injectedSrcs.add(src);
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    for (const [name, value] of Object.entries(attrs ?? {})) script.setAttribute(name, value);
    head.appendChild(script);
  };

  if (typeof tags.ga4 === "string" && tags.ga4) {
    w.dataLayer = w.dataLayer || [];
    w.gtag = function gtag() {
      w.dataLayer!.push(arguments);
    };
    w.gtag("js", new Date());
    w.gtag("config", tags.ga4);
    add(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
  }

  if (typeof tags.clarity === "string" && tags.clarity) {
    if (!w.clarity) {
      w.clarity = function clarity(...args: unknown[]) {
        const c = w.clarity as ClarityFn;
        c.q = c.q || [];
        c.q.push(args);
      };
    }
    add(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
  }

  if (typeof tags.gtm === "string" && tags.gtm) {
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    add(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
  }

  if (typeof tags.cloudflare === "string" && tags.cloudflare) {
    add("https://static.cloudflareinsights.com/beacon.min.js", {
      "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
    });
  }

  const plausibleSrc = tags.plausible?.src;
  if (typeof plausibleSrc === "string" && plausibleSrc) {
    const attrs: Record<string, string> = {};
    if (typeof tags.plausible?.domain === "string" && tags.plausible.domain) {
      attrs["data-domain"] = tags.plausible.domain;
    }
    add(plausibleSrc, attrs);
  }
}

export function AnalyticsTags() {
  useEffect(() => {
    // Preview deployments (and dev, where the build env is unset) stay dark.
    if (isPreviewDeployment()) return;
    const tags = (siteConfig as { analyticsTags?: AnalyticsTagsConfig | null }).analyticsTags;
    if (!tags) return;
    try {
      injectAnalyticsTags(tags);
    } catch {
      // Analytics must never break the page.
    }
  }, []);

  return null;
}

export default AnalyticsTags;
