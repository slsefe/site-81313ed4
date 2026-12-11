"use client";

import { useEffect, useState } from "react";
import { type UiStrings } from "@/lib/ui-strings";

// The trust line beside the pricing offer (owner request orq_r85v94wv0w): the
// real 7-day result count, read from the site's own event store. The number
// renders only once it has been measured — 0 shows as 0, and nothing is
// invented while the endpoint is unreachable (the line then stays silent).
export default function RealStatsLine({ strings: t }: { strings: UiStrings }) {
  const [stats, setStats] = useState<{ results7d: number; visits7d: number } | null>(null);

  useEffect(() => {
    let alive = true;
    window
      .fetch("/api/_site/stats", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { results7d?: unknown; visits7d?: unknown } | null) => {
        if (!alive || !d || typeof d.results7d !== "number") return;
        setStats({
          results7d: d.results7d,
          visits7d: typeof d.visits7d === "number" ? d.visits7d : 0,
        });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (!stats) return null;
  return (
    <p className="stats-line" data-testid="real-stats-line">
      {t.statsLabel}：<strong>{stats.results7d}</strong> {t.statsUnit}
      <span className="stats-note">{t.statsNote}</span>
    </p>
  );
}
