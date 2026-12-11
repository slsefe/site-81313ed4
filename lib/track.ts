"use client";

import { buildEnvironment } from "@/lib/site-config";

// Shared first-party event beacon (owner request orq_ra3sgzp1p1 / P26): every
// send path carries the build environment it came from, so production traffic
// and preview/QA traffic never mix when the funnel is read, and no required
// field is silently dropped by the backend.
export function trackEvent(name: string, props?: Record<string, unknown>) {
  try {
    const body = JSON.stringify({
      name,
      props: props ?? {},
      path: typeof location !== "undefined" ? location.pathname : "",
      environment: buildEnvironment(),
    });
    window
      .fetch("/api/_site/events", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      })
      .catch(() => {});
  } catch {
    /* telemetry is fire-and-forget */
  }
}
