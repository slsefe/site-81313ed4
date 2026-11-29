"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { capabilityById, capabilityRunners } from "@/lib/capabilities";
import type { PageTable } from "@/lib/content";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

// The first-screen tool: ten broad-based indices, one per row, with PE/PB,
// their 10-year percentile bands (cool = cheap, warm = expensive), a market
// filter, sorting and search. All data comes from the frozen weekly snapshot
// (content prop); the capability runner does the filtering (data-operation
// contract), market filter and sort are instant client work on top of it.

type IndexRow = {
  key: string;
  name: string;
  code: string;
  market: "cn" | "hk";
  dataDate: string;
  cells: string[];
  pe: number | null;
  pePct: number | null;
  pb: number | null;
  pbPct: number | null;
  temp: string;
};

type SortKey = "index" | "pe" | "pePct" | "pb" | "pbPct" | "temp";

// Only the 10-year window is verified against the frozen weekly snapshot so
// far; the other windows stay disabled and labelled 核验中 instead of being
// clickable and answering "—" (maker decision: never a clickable control
// that only produces a dash).
const WINDOWS = [
  { value: "10y", labelKey: "window10y", ready: true },
  { value: "5y", labelKey: "window5y", ready: false },
  { value: "3y", labelKey: "window3y", ready: false },
  { value: "1y", labelKey: "window1y", ready: false },
  { value: "all", labelKey: "windowAll", ready: false },
] as const;

const MARKETS = [
  { value: "all", labelKey: "marketAll" },
  { value: "cn", labelKey: "marketA" },
  { value: "hk", labelKey: "marketHK" },
] as const;

const TEMP_RANK: Record<string, number> = { 极冷: 0, 偏冷: 1, 正常: 2, 偏热: 3, 极热: 4 };

function toNumber(raw?: string): number | null {
  if (!raw) return null;
  const value = Number(raw.replace(/[%,\s]/g, ""));
  return Number.isFinite(value) ? value : null;
}

function deriveRow(row: PageTable["rows"][number]): IndexRow {
  const cells = row.cells;
  const head = cells[0] ?? "";
  const parsed = /^([^（]+)（([^）]+)）$/.exec(head);
  const name = parsed ? parsed[1].trim() : head;
  const code = parsed ? parsed[2].trim() : head;
  return {
    key: row.recordKey ?? code,
    name,
    code,
    market: /^[0-9]/.test(code) ? "cn" : "hk",
    dataDate: row.recordKey?.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ?? row.observedAt ?? "",
    cells,
    pe: toNumber(cells[1]),
    pePct: toNumber(cells[2]),
    pb: toNumber(cells[3]),
    pbPct: toNumber(cells[4]),
    temp: cells[5] ?? "",
  };
}

// Guaranteed floor for the tool's output surface: a plain substring filter
// over the frozen weekly rows. Whatever shape the capability runner returns,
// the table falls back to this, so a success state is never an empty surface
// (jtbd-e2e regression: success reached, output empty).
function localFilter(rows: PageTable["rows"], query: string): PageTable["rows"] {
  const q = query.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((row) => {
    const head = (row.cells?.[0] ?? "").toLowerCase();
    return head.includes(q) || (row.recordKey ?? "").toLowerCase().includes(q);
  });
}

// Each percentile's chip is generated from that percentile's own number
// (低估 <30，适中 30–70，高估 ≥70) — never from the row-level temperature.
// 中证1000 PB 8.1% therefore reads 低估 while the row keeps its own overall
// temperature column (口径透明: badge and number can no longer contradict).
function pctChip(pct: number | null, t: UiStrings): { cls: string; label: string } {
  if (pct == null) return { cls: "mid", label: t.chipMid };
  if (pct < 30) return { cls: "low", label: t.chipLow };
  if (pct >= 70) return { cls: "high", label: t.chipHigh };
  return { cls: "mid", label: t.chipMid };
}

// Cool → warm temperature scale, anchored in the document palette
// (cool indigo-blue → brand green → warm rust) as the percentile climbs.
function bandColor(pct: number): string {
  const stops: Array<[number, [number, number, number]]> = [
    [0, [35, 80, 110]],
    [50, [13, 106, 88]],
    [100, [166, 61, 47]],
  ];
  let lo = stops[0];
  let hi = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i += 1) {
    if (pct >= stops[i][0] && pct <= stops[i + 1][0]) {
      lo = stops[i];
      hi = stops[i + 1];
      break;
    }
  }
  const span = hi[0] - lo[0] || 1;
  const t = (pct - lo[0]) / span;
  const mix = lo[1].map((v, i) => Math.round(v + (hi[1][i] - v) * t));
  return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
}

function trackEvent(name: string, props?: Record<string, unknown>) {
  try {
    const body = JSON.stringify({ name, props: props ?? {}, path: typeof location !== "undefined" ? location.pathname : "" });
    window.fetch("/api/_site/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    /* telemetry is fire-and-forget */
  }
}

export type ValuationTableProps = {
  table: PageTable;
  title: string;
  strings: UiStrings;
};

export default function ValuationTable({ table, title, strings: t }: ValuationTableProps) {
  const contract = capabilityById("valuation-query");
  const [query, setQuery] = useState("");
  const [win, setWin] = useState("10y");
  const [market, setMarket] = useState("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" } | null>(null);
  // Filter state only: what the capability-runner effect is doing (idle /
  // working / empty). The tool's success state is never stored here — it is
  // derived from the queried row below, so success can never render without
  // its output surface (jtbd-e2e: success reached while the output was empty).
  const [filterState, setFilterState] = useState<"idle" | "working" | "empty">("idle");
  // The index whose query the visitor last ran (row query button, or Enter in
  // the search box over the top match). Its detail card is the output surface.
  const [queriedKey, setQueriedKey] = useState<string | null>(null);
  const [rawRows, setRawRows] = useState<PageTable["rows"]>(table.rows);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [favs, setFavs] = useState<string[]>([]);
  const [authed, setAuthed] = useState(false);
  const [favNotice, setFavNotice] = useState<{ msg: string; upgrade: boolean } | null>(null);
  const [compareSlots, setCompareSlots] = useState(3);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<{ msg: string; upgrade: boolean } | null>(null);
  const [alertBusy, setAlertBusy] = useState<string | null>(null);
  const [alertNotice, setAlertNotice] = useState<{ msg: string; upgrade: boolean } | null>(null);
  const authedRef = useRef(false);

  const allRows = useMemo(() => table.rows.map(deriveRow), [table]);
  const rawDerived = useMemo(() => rawRows.map(deriveRow), [rawRows]);

  const displayed = useMemo(() => {
    let rows = rawDerived;
    if (market !== "all") rows = rows.filter((r) => r.market === market);
    if (sort) {
      const dir = sort.dir === "asc" ? 1 : -1;
      const value = (r: IndexRow): number => {
        switch (sort.key) {
          case "pe": return r.pe ?? Number.POSITIVE_INFINITY;
          case "pePct": return r.pePct ?? Number.POSITIVE_INFINITY;
          case "pb": return r.pb ?? Number.POSITIVE_INFINITY;
          case "pbPct": return r.pbPct ?? Number.POSITIVE_INFINITY;
          case "temp": return TEMP_RANK[r.temp] ?? 2;
          case "index": return 0;
        }
      };
      rows = [...rows].sort((a, b) => (sort.key === "index" ? a.name.localeCompare(b.name, "zh-Hans-CN") : value(a) - value(b)) * dir);
    }
    return rows;
  }, [rawDerived, market, sort]);

  const summary = useMemo(() => {
    const rank = (temp: string) => TEMP_RANK[temp] ?? 2;
    const low = allRows.filter((r) => rank(r.temp) <= 1).length;
    const high = allRows.filter((r) => rank(r.temp) >= 3).length;
    const pcts = allRows.map((r) => r.pePct).filter((v): v is number => v != null).sort((a, b) => a - b);
    const mid = pcts.length % 2 === 1 ? pcts[(pcts.length - 1) / 2] : pcts.length ? (pcts[pcts.length / 2 - 1] + pcts[pcts.length / 2]) / 2 : 0;
    return { low, high, median: mid.toFixed(1) };
  }, [allRows]);

  // Search and window go through the capability runner (the DOM hook contract);
  // market filter and sort are instant client work on the runner's result.
  // This effect only binds rows and reports idle/working/empty — it must never
  // flip the tool to success: success means "a queried index's detail card is
  // bound", and granting it on mere filtering is what produced an empty
  // output surface under a success state (jtbd-e2e regression, 3rd repeat).
  useEffect(() => {
    let alive = true;
    setFilterState("working");
    const dataset = { columns: table.columns, rows: table.rows, lastCheckedAt: table.lastCheckedAt };
    const run = capabilityRunners["valuation-query"];
    if (!contract || !run) {
      const rows = localFilter(table.rows, query);
      setRawRows(rows);
      setFilterState(rows.length === 0 ? "empty" : "idle");
      return () => { alive = false; };
    }
    run({ search: query, window: win }, { params: contract.params, dataset })
      .then((result) => {
        if (!alive) return;
        const out = (result.status === "success" ? result.table?.rows ?? [] : []) as unknown as PageTable["rows"];
        // Prefer rows that actually carry the rendered cells; otherwise fall
        // back to the local snapshot filter so the output surface always
        // fills with the real numbers once the query ran.
        const usable = out.filter((row) => Array.isArray(row.cells) && row.cells.length > 1);
        const rows = usable.length ? usable : localFilter(table.rows, query);
        setRawRows(rows);
        setFilterState(rows.length === 0 ? "empty" : "idle");
      })
      .catch(() => {
        if (!alive) return;
        const rows = localFilter(table.rows, query);
        setRawRows(rows);
        setFilterState(rows.length === 0 ? "empty" : "idle");
      });
    trackEvent("valuation-query-run", { window: win, hasQuery: query.length > 0 });
    return () => {
      alive = false;
    };
  }, [query, win, contract, table]);

  // Favorites live in this browser (no sign-in needed); once signed in they
  // sync to the account, capped at 5 for the free plan.
  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem("bfzs.favorites") ?? "[]");
      if (Array.isArray(saved)) setFavs(saved.filter((c): c is string => typeof c === "string"));
    } catch { /* fresh browser */ }
    // 水合完成前的 ☆ 点击由页面内联脚本（earlyFavScript）直接写入本地存储；
    // 读存完毕后交还 React：此后内联脚本不再拦截点击，避免双写。
    (window as unknown as { __bfzsHydrated?: boolean }).__bfzsHydrated = true;
    // 内联脚本每次写存后广播 bfzs:favs，组件重读本地存储，两条路径就此汇合。
    const onStoreChange = () => {
      try {
        const saved2 = JSON.parse(window.localStorage.getItem("bfzs.favorites") ?? "[]");
        if (Array.isArray(saved2)) setFavs(saved2.filter((c): c is string => typeof c === "string"));
      } catch { /* keep current list */ }
    };
    document.addEventListener("bfzs:favs", onStoreChange);
    window
      .fetch("/api/auth/me", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (me: { authenticated?: boolean; googleConfigured?: boolean; entitlement?: { compare_slots?: number } | null } | null) => {
        // 对比上限来自计划契约（compare_slots：免费 3，专业 5）；匿名访客拿到免费额度。
        if (typeof me?.entitlement?.compare_slots === "number" && me.entitlement.compare_slots > 0) {
          setCompareSlots(me.entitlement.compare_slots);
        }
        if (!me || me.googleConfigured === false || !me.authenticated) return;
        authedRef.current = true;
        setAuthed(true);
        try {
          const res = await window.fetch("/api/favorites", { headers: { accept: "application/json" } });
          const data = (await res.json()) as { codes?: unknown };
          if (Array.isArray(data.codes)) {
            const cloud = data.codes.filter((c): c is string => typeof c === "string");
            setFavs((prev) => Array.from(new Set([...prev, ...cloud])));
          }
        } catch { /* keep local list */ }
      })
      .catch(() => { /* offline or Worker not serving yet */ });
    return () => document.removeEventListener("bfzs:favs", onStoreChange);
  }, []);

  function toggleFav(row: IndexRow) {
    // 本地存储是唯一事实源：水合前的内联脚本可能已写入，React 状态可能落后存储一步。
    let cur = favs;
    try {
      const saved = JSON.parse(window.localStorage.getItem("bfzs.favorites") ?? "[]");
      if (Array.isArray(saved)) cur = saved.filter((c): c is string => typeof c === "string");
    } catch { /* keep state list */ }
    const adding = !cur.includes(row.code);
    if (adding) {
      // 游客本地收藏不设上限（PRD：免登录本地保存）；登录云同步上限 5 只由服务端与前端共同执行。
      if (authedRef.current && cur.length >= 5) {
        setFavNotice({ msg: formatMessage(t.favCloudLimitFmt, { n: cur.length }), upgrade: true });
        return;
      }
    }
    const next = adding ? [...cur, row.code] : cur.filter((c) => c !== row.code);
    setFavs(next);
    setFavNotice(null);
    try {
      window.localStorage.setItem("bfzs.favorites", JSON.stringify(next));
    } catch { /* private mode: keep in memory */ }
    if (authedRef.current && next.length <= 5) {
      window
        .fetch("/api/favorites", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ codes: next }) })
        .catch(() => { /* retry on next toggle */ });
    }
    trackEvent("favorite-toggle", { code: row.code, adding });
  }

  // 分位提醒（POST /api/alerts）：免费与匿名都会收到升级拦截而不是报错；
  // 专业版创建成功时路由如实说明邮件通道尚未接入。
  async function requestAlert(row: IndexRow) {
    if (alertBusy) return;
    setAlertBusy(row.code);
    setAlertNotice(null);
    trackEvent("alert-request", { code: row.code });
    try {
      const res = await window.fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code: row.code }),
      });
      const data = (await res.json().catch(() => null)) as { error?: string; message?: string; email_channel?: string } | null;
      if (res.ok) {
        const pending = data?.email_channel && data.email_channel !== "connected";
        setAlertNotice({ msg: `「${row.name}」的提醒已保存。${pending ? "邮件通知通道还没有接入，接入后才会开始发送。" : "达到阈值时会邮件提醒你。"}`, upgrade: false });
      } else if (res.status === 401 || res.status === 402 || res.status === 403 || data?.error === "upgrade_required") {
        setAlertNotice({ msg: data?.message ?? "分位提醒是专业版权益，升级后每账号可设 10 条。", upgrade: true });
      } else {
        setAlertNotice({ msg: data?.message ?? "提醒暂时无法创建，请稍后再试。", upgrade: false });
      }
    } catch {
      setAlertNotice({ msg: "网络异常，提醒没有创建，请稍后再试。", upgrade: false });
    } finally {
      setAlertBusy(null);
    }
  }

  // 数据导出（GET /api/export）：专业版直接下载全部历史快照 CSV；
  // 免费/匿名点击得到升级拦截文案，而不是跳转或报错。
  async function runExport() {
    if (exporting) return;
    setExporting(true);
    setExportNotice(null);
    trackEvent("export-click", {});
    try {
      const res = await window.fetch("/api/export", { headers: { accept: "text/csv,application/json" } });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `valuation-snapshots-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setExportNotice({ msg: "已开始下载全部历史快照 CSV。", upgrade: false });
        return;
      }
      const data = (await res.json().catch(() => null)) as { error?: string; message?: string } | null;
      if (res.status === 401 || res.status === 402 || res.status === 403 || data?.error === "upgrade_required") {
        setExportNotice({ msg: data?.message ?? "数据导出是专业版权益，需要登录并升级后使用。", upgrade: true });
      } else {
        setExportNotice({ msg: data?.message ?? "导出暂时不可用，请稍后再试。", upgrade: false });
      }
    } catch {
      setExportNotice({ msg: "网络异常，导出没有完成，请稍后再试。", upgrade: false });
    } finally {
      setExporting(false);
    }
  }

  // chipFor(temp) was removed: each percentile's chip is generated from that
  // percentile's own value (pctChip above), never from the row temperature.
  const tempCls = (temp: string): string => {
    const rank = TEMP_RANK[temp] ?? 2;
    if (rank <= 1) return "cool";
    if (rank >= 3) return "warm";
    return "norm";
  };

  const columns: Array<{ key: SortKey | "ps"; label: string; sub: string | null; sortable: boolean }> = [
    { key: "index", label: table.columns[0] ?? t.colIndex, sub: null, sortable: true },
    { key: "pe", label: table.columns[1] ?? t.colPe, sub: t.caliberPe, sortable: true },
    { key: "pePct", label: table.columns[2] ?? t.colPePct, sub: win === "10y" ? t.caliberPct10y : t.psMissingShort, sortable: true },
    { key: "pb", label: table.columns[3] ?? t.colPb, sub: t.caliberPe, sortable: true },
    { key: "pbPct", label: table.columns[4] ?? t.colPbPct, sub: win === "10y" ? t.caliberPct10y : t.psMissingShort, sortable: true },
    { key: "ps", label: t.colPs, sub: t.psMissingShort, sortable: false },
    { key: "temp", label: table.columns[5] ?? t.colTemp, sub: null, sortable: true },
  ];

  const favRows = useMemo(
    () => favs.slice(0, compareSlots).map((code) => allRows.find((r) => r.code === code)).filter((r): r is IndexRow => Boolean(r)),
    [favs, allRows, compareSlots],
  );

  // The row the visitor queried (row query button, or Enter in the search box
  // over the top match). Its detail card is the tool's output surface.
  const queriedRow = useMemo(
    () => (queriedKey ? allRows.find((r) => r.key === queriedKey) ?? null : null),
    [queriedKey, allRows],
  );

  // A row query is the tool's real action: bind this index's detail card
  // (name, PE, PB, both percentiles, each with its caliber and data date) and
  // only then read success. Success itself is derived below from the bound
  // row, so an empty success surface is structurally impossible.
  function runQuery(row: IndexRow) {
    setQueriedKey(row.key);
    setExpanded(row.key);
    trackEvent("valuation-query-run", { code: row.code, window: win, via: "row-query" });
  }

  function queryFromSearch() {
    const first = displayed[0];
    if (first) runQuery(first);
  }

  // Success holds exactly while the queried index's detail card is rendered;
  // otherwise the honest filter state (idle / working / empty) shows.
  // 对比视图打开（收藏 ≥2）时，对比表本身就是本工具的输出面。
  const compareActive = compareOpen && favRows.length >= 2;
  // 成功态 = 已绑定查询结果，或对比视图已打开：两者都保证输出面真实存在，
  // success 下输出面永不为空（route-1 输出断言）；其余显示诚实的筛选状态。
  const viewState = queriedRow || compareActive ? "success" as const : filterState;

  // 水合兜底：React 接管前点到的 ☆ 不会丢。内联脚本在捕获阶段把点击写入本地存储；
  // hydration 完成后（__bfzsHydrated）退出，点击交还 React。刻意不改 DOM：星标、
  // 对比条都等 React 读存后统一渲染，避免水合前后 DOM 不一致触发 React 水合报错。
  const earlyFavScript = `(function () {
    if (window.__bfzsFavEarly) return;
    window.__bfzsFavEarly = true;
    var KEY = "bfzs.favorites";
    function read() {
      try {
        var v = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(v) ? v.filter(function (c) { return typeof c === "string"; }) : [];
      } catch (e) { return []; }
    }
    document.addEventListener("click", function (e) {
      if (window.__bfzsHydrated) return;
      var el = e.target;
      var btn = el && el.closest ? el.closest("button.fav[data-code]") : null;
      if (!btn) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      var code = btn.getAttribute("data-code");
      var cur = read();
      var next = cur.indexOf(code) >= 0 ? cur.filter(function (c) { return c !== code; }) : cur.concat([code]);
      try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (err) {}
      document.dispatchEvent(new CustomEvent("bfzs:favs"));
    }, true);
  })();`;

  return (
    <section
      id="valuation-table"
      className="tool"
      data-capability="valuation-query"
      data-operation="dataset-query"
      data-state={viewState}
      aria-label={t.toolTitleAria}
    >
      <script dangerouslySetInnerHTML={{ __html: earlyFavScript }} />
      <div className="tool-head">
        <h2>{title}</h2>
      </div>

      <div className="toolcontrols">
        <label className="sr-only" htmlFor="q">{t.searchLabel}</label>
        <input
          id="q"
          type="search"
          autoComplete="off"
          placeholder={t.searchPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") queryFromSearch();
          }}
        />
        <div className="wins" role="group" aria-label={t.windowLabel}>
          {WINDOWS.map((w) => (
            <button
              key={w.value}
              type="button"
              className="win"
              data-window={w.value}
              aria-pressed={win === w.value}
              disabled={!w.ready}
              title={w.ready ? undefined : "该时间窗分位仍在核验中，暂未开放"}
              onClick={() => setWin(w.value)}
            >
              {t[w.labelKey]}
              {!w.ready ? <span className="win-pending">核验中</span> : null}
            </button>
          ))}
        </div>
        <div className="wins" role="group" aria-label={t.marketLabel}>
          {MARKETS.map((m) => (
            <button key={m.value} type="button" className="win" data-market={m.value} aria-pressed={market === m.value} onClick={() => setMarket(m.value)}>
              {t[m.labelKey]}
            </button>
          ))}
        </div>
      </div>

      {win !== "10y" && <p className="toolnote" role="status">{t.windowNote}</p>}
      {favNotice && (
        <p className="toolnote" role="status">
          {favNotice.msg} {favNotice.upgrade && <a className="qlink" href="/pricing/">{t.upgradeCta}</a>}
        </p>
      )}
      {alertNotice && (
        <p className="toolnote" role="status">
          {alertNotice.msg} {alertNotice.upgrade && <a className="qlink" href="/pricing/">{t.upgradeCta}</a>}
        </p>
      )}
      {exportNotice && (
        <p className="toolnote" role="status">
          {exportNotice.msg} {exportNotice.upgrade && <a className="qlink" href="/pricing/">{t.upgradeCta}</a>}
        </p>
      )}

      <div className="sumstats">
        <div className="sumstat is-low">
          <div className="sumnum">{summary.low}<span className="sumunit">{t.sumCountUnit}</span></div>
          <div className="sumlabel">{t.sumLowLabel}</div>
        </div>
        <div className="sumstat is-high">
          <div className="sumnum">{summary.high}<span className="sumunit">{t.sumCountUnit}</span></div>
          <div className="sumlabel">{t.sumHighLabel}</div>
        </div>
        <div className="sumstat">
          <div className="sumnum">{summary.median}</div>
          <div className="sumlabel">{t.sumMedianLabel}</div>
        </div>
      </div>

      <div className="legend">
        <span className="legend-item">
          <span className="legend-band" aria-hidden="true"><i style={{ width: "70%" }} /></span>
          {t.legendBands}
        </span>
        <span className="legend-item">
          <span className={`chip low`} aria-hidden="true">{t.chipLow}</span>
          <span className={`chip mid`} aria-hidden="true">{t.chipMid}</span>
          <span className={`chip high`} aria-hidden="true">{t.chipHigh}</span>
          {t.legendChips.replace("徽章：", "")}
        </span>
        <span className="legend-item warn">{t.legendUpDown}</span>
      </div>

      <p className="sr-only" role="status">{formatMessage(t.resultCountFmt, { n: displayed.length })}</p>

      {/* 查询结果区：详情卡固定渲染在这里；当前筛选不含所查指数时加一行说明。
          对比视图打开时让位给对比表（data-output 唯一）。 */}
      {queriedRow && !compareActive && (
        <div className="pinned-result" data-output="valuation-query-result" data-query-code={queriedRow.code}>
          {!displayed.some((r) => r.key === queriedRow.key) && (
            <p className="pinned-note">{formatMessage(t.pinnedNoteFmt, { name: queriedRow.name })}</p>
          )}
          <DetailCard
            row={queriedRow}
            t={t}
            peChip={pctChip(queriedRow.pePct, t)}
            pbChip={pctChip(queriedRow.pbPct, t)}
            pctOk={win === "10y" && queriedRow.pePct != null}
            pbPctOk={win === "10y" && queriedRow.pbPct != null}
            alertBusy={alertBusy === queriedRow.code}
            onAlert={() => requestAlert(queriedRow)}
          />
        </div>
      )}

      <div className="tablewrap" data-output="valuation-table">
        <table className="val">
          <caption className="sr-only">{table.caption}</caption>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col.key} scope="col" aria-sort={sort?.key === col.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                  {col.sortable ? (
                    <button
                      type="button"
                      className="sort"
                      onClick={() =>
                        setSort((prev) =>
                          prev && prev.key === col.key ? { key: col.key as SortKey, dir: prev.dir === "asc" ? "desc" : "asc" } : { key: col.key as SortKey, dir: "asc" },
                        )
                      }
                      aria-label={
                        sort?.key === col.key && sort.dir === "asc"
                          ? formatMessage(t.sortToDesc, { col: col.label })
                          : formatMessage(t.sortToAsc, { col: col.label })
                      }
                    >
                      {col.label}
                      <span className="arrow" aria-hidden="true">{sort?.key === col.key ? (sort.dir === "asc" ? "↑" : "↓") : ""}</span>
                    </button>
                  ) : (
                    <span>{col.label}</span>
                  )}
                  {col.sub && <span className="th-cal">{col.sub}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayed.map((row) => {
              const tcls = tempCls(row.temp);
              const isFav = favs.includes(row.code);
              const isOpen = expanded === row.key;
              const pctOk = win === "10y" && row.pePct != null;
              const pbPctOk = win === "10y" && row.pbPct != null;
              return (
                <FragmentRow
                  key={row.key}
                  row={row}
                  t={t}
                  peChip={pctChip(row.pePct, t)}
                  pbChip={pctChip(row.pbPct, t)}
                  tcls={tcls}
                  isFav={isFav}
                  isOpen={isOpen}
                  isQueried={queriedRow?.key === row.key}
                  pctOk={pctOk}
                  pbPctOk={pbPctOk}
                  alertBusy={alertBusy === row.code}
                  onFav={() => toggleFav(row)}
                  onQuery={() => runQuery(row)}
                  onAlert={() => requestAlert(row)}
                  bandColor={bandColor}
                />
              );
            })}
          </tbody>
        </table>
      </div>

      {displayed.length === 0 && (
        <div className="empty" role="status">
          <p>{t.emptyResult}</p>
          <p className="empty-sub">{t.psMissingNote}</p>
        </div>
      )}

      {favs.length >= 2 && (
        <div className="compare-bar">
          <button type="button" className="win" aria-pressed={compareOpen} onClick={() => setCompareOpen(!compareOpen)}>
            {compareOpen
              ? t.compareHide
              /* 对比上限取当前计划的 compareSlots（免费 3 / 专业 5），不再沿用字符串目录里硬编码的 /3。 */
              : formatMessage(t.compareShowFmt, { n: Math.min(favs.length, compareSlots) }).replace("/3", `/${compareSlots}`)}
          </button>
          {favs.length > compareSlots && <a className="qlink" href="/pricing/">{t.upgradeCta}</a>}
        </div>
      )}
      <div className="compare-bar export-bar">
        <button
          type="button"
          className="btn btn-line export-btn"
          data-jtbd-action="download"
          onClick={runExport}
          disabled={exporting}
          aria-busy={exporting || undefined}
        >
          {exporting ? "正在生成 CSV…" : "导出 CSV"}
        </button>
        <span className="export-note">全部历史快照一次打包 · 专业版每月 30 次 · 免费版点击后可见升级说明</span>
      </div>
      {compareOpen && favRows.length >= 2 && (
        <div className="compare" data-output="valuation-query-result" data-query-code={favRows.map((r) => r.code).join(",")}>
          <h3 className="compare-title">{t.compareTitle}</h3>
          <div className="compare-scroll">
            <table className="val comparetable">
              <thead>
                <tr>
                  <th scope="col">{t.colIndex}</th>
                  <th scope="col">{t.colPe}</th>
                  <th scope="col">{t.colPePct}</th>
                  <th scope="col">{t.colPb}</th>
                  <th scope="col">{t.colPbPct}</th>
                  <th scope="col">{t.colTemp}</th>
                </tr>
              </thead>
              <tbody>
                {favRows.map((row) => {
                  const peChip = pctChip(row.pePct, t);
                  const pbChip = pctChip(row.pbPct, t);
                  return (
                    <tr key={row.key}>
                      <td data-label={t.colIndex}><b>{row.name}</b></td>
                      <td className="num" data-label={t.colPe}>{row.cells[1]}</td>
                      <td className="num" data-label={t.colPePct}>{row.cells[2]} <span className={`chip ${peChip.cls}`}>{peChip.label}</span></td>
                      <td className="num" data-label={t.colPb}>{row.cells[3]}</td>
                      <td className="num" data-label={t.colPbPct}>{row.cells[4]} <span className={`chip ${pbChip.cls}`}>{pbChip.label}</span></td>
                      <td data-label={t.colTemp}><span className={`temp temp-${tempCls(row.temp)}`}>{row.temp}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </section>
  );
}

// One index row plus, when expanded, its detail row (three stat cards, a
// plain-language read, and the honest pending state of the 10-year chart).
// 查询结果卡：固定渲染在表格上方的结果区（pinned-result），不再嵌在行内；
// 被市场/搜索筛选筛掉的指数，其结果仍可见（route-1 输出断言的输出面）。
function DetailCard(props: {
  row: IndexRow;
  t: UiStrings;
  peChip: { cls: string; label: string };
  pbChip: { cls: string; label: string };
  pctOk: boolean;
  pbPctOk: boolean;
  alertBusy: boolean;
  onAlert: () => void;
}) {
  const { row, t, peChip, pbChip, pctOk, pbPctOk, onAlert } = props;
  // D05 口径：分位 = 更便宜交易日占比（越冷越便宜）。白话解读直接用分位值本身，
  // 不做 100−分位 反向换算，且必须带 %，与表格徽章、FAQ、温度带图例同一口径。
  const below =
    row.cells[2] && row.cells[2] !== "—"
      ? row.cells[2]
      : row.pePct != null ? row.pePct.toFixed(1) + "%" : "—";
  return (
    <div className="detail">
              <div className="detail-head">
                <h3 className="detail-title">
                  {row.name} {row.code}（{row.market === "hk" ? t.marketHK : t.marketA}）
                </h3>
                <span className="detail-date">{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</span>
              </div>
              <div className="statcards">
                <div className="statcard">
                  <div className="statlabel">{t.detailPe}</div>
                  <div className="statvalue">{row.cells[1] || "—"}</div>
                  <div className="statmeta">{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</div>
                </div>
                <div className="statcard">
                  <div className="statlabel">{t.detailPb}</div>
                  <div className="statvalue">{row.cells[3] || "—"}</div>
                  <div className="statmeta">{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</div>
                </div>
                <div className="statcard">
                  <div className="statlabel">{t.detailPePct}</div>
                  <div className="statvalue">{row.cells[2] || "—"}</div>
                  <div className="statmeta">
                    {pctOk ? (
                      <><span className={`chip ${peChip.cls}`}>{peChip.label}</span>，{t.colTemp} {row.temp}，{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</>
                    ) : (
                      <>核验中，暂无数据（{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}）</>
                    )}
                  </div>
                </div>
                <div className="statcard">
                  <div className="statlabel">PB 分位</div>
                  <div className="statvalue">{row.cells[4] || "—"}</div>
                  <div className="statmeta">
                    {pbPctOk ? (
                      <><span className={`chip ${pbChip.cls}`}>{pbChip.label}</span>，{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</>
                    ) : (
                      <>核验中，暂无数据（{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}）</>
                    )}
                  </div>
                </div>
              </div>
              <div className="detail-actions">
                <button type="button" className="btn btn-line" data-jtbd-action="create-alert" onClick={onAlert} disabled={alertBusy}>
                  {alertBusy ? "创建中…" : "设分位提醒"}
                </button>
                <span className="detail-actions-note">专业版权益 · 每账号 10 条 · 邮件通道接入后发送</span>
              </div>
              <p className="plain-read">
                {formatMessage(t.plainReadFmt, { name: row.name, pePct: row.cells[2] ?? "—", below, pbPct: row.cells[4] ?? "—" })}
              </p>
              <div className="trend">
                <div className="trend-state">{t.trendPending}</div>
                <p className="trend-note">{t.trendNote}</p>
                <p className="trend-source">{t.trendSource}</p>
              </div>
            </div>
  );
}

function FragmentRow(props: {
  row: IndexRow;
  t: UiStrings;
  peChip: { cls: string; label: string };
  pbChip: { cls: string; label: string };
  tcls: string;
  isFav: boolean;
  isOpen: boolean;
  isQueried: boolean;
  pctOk: boolean;
  pbPctOk: boolean;
  alertBusy: boolean;
  onFav: () => void;
  onQuery: () => void;
  onAlert: () => void;
  bandColor: (pct: number) => string;
}) {
  const { row, t, peChip, pbChip, tcls, isFav, isOpen, isQueried, pctOk, pbPctOk, onFav, onQuery, bandColor } = props;
  const pePct = row.pePct ?? 0;
 return (
    <>
      <tr className={`${isQueried ? "hit" : ""} ${isOpen ? "open" : ""} data-row`.trim() || undefined} data-queried={isQueried || undefined}>
        <td className="idx-td">
          <button type="button" className="fav" data-code={row.code} aria-pressed={isFav} aria-label={formatMessage(isFav ? t.favRemoveFmt : t.favAddFmt, { name: row.name })} onClick={onFav}>
            <span aria-hidden="true">{isFav ? "★" : "☆"}</span>
          </button>
          <button
            type="button"
            className="idx-btn"
            data-jtbd-action="query"
            aria-expanded={isOpen}
            aria-label={`${row.name} ${row.code}（${row.market === "hk" ? t.marketHK : t.marketA}）`}
            onClick={onQuery}
          >
            <b>{row.name}</b>
            <small>
              {row.code}（{row.market === "hk" ? t.marketHK : t.marketA}）
              {row.market === "hk" && row.dataDate ? `，${formatMessage(t.detailDataDateFmt, { date: row.dataDate.slice(5) })}` : ""}
            </small>
          </button>
        </td>
        <td className="num" data-label={t.colPe} title={`${t.caliberPe}，${formatMessage(t.detailDataDateFmt, { date: row.dataDate })}`}>
          {row.cells[1]}
        </td>
        <td className="bandwrap" data-label={t.colPePct}>
          {pctOk ? (
            <div className="bandcell">
              <span className="band" aria-hidden="true"><i key={row.key} style={{ width: `${pePct}%`, background: bandColor(pePct) }} /></span>
              <span className="pctline">
                {row.cells[2]} <span className={`chip ${peChip.cls}`}>{peChip.label}</span>
              </span>
            </div>
          ) : (
            <span className="miss" title={t.windowNote}>—</span>
          )}
        </td>
        <td className="num" data-label={t.colPb} title={`${t.caliberPe}，${formatMessage(t.detailDataDateFmt, { date: row.dataDate })}`}>
          {row.cells[3]}
        </td>
        <td className="bandwrap" data-label={t.colPbPct}>
          {pbPctOk ? (
            <div className="bandcell">
              <span className="band" aria-hidden="true"><i key={`${row.key}-pb`} style={{ width: `${row.pbPct ?? 0}%`, background: bandColor(row.pbPct ?? 0) }} /></span>
              <span className="pctline">
                {row.cells[4]} <span className={`chip ${pbChip.cls}`}>{pbChip.label}</span>
              </span>
            </div>
          ) : (
            <span className="miss" title={t.windowNote}>—</span>
          )}
        </td>
        <td className="num miss" data-label={t.colPs} title={t.psMissingShort}>—</td>
        <td data-label={t.colTemp}>
          <span className={`temp temp-${tcls}`}>{row.temp}</span>
        </td>
      </tr>

    </>
  );
}
