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

const WINDOWS = [
  { value: "10y", labelKey: "window10y" },
  { value: "5y", labelKey: "window5y" },
  { value: "3y", labelKey: "window3y" },
  { value: "1y", labelKey: "window1y" },
  { value: "all", labelKey: "windowAll" },
] as const;

// The window whose percentiles the owner has verified and published this
// snapshot; the others stay disabled and labelled 核验中 until then.
const VERIFIED_WINDOW = "10y";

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

// The 低估/适中/高估 badge follows each percentile number (≤20% 低估,
// ≥80% 高估), never the row temperature: 中证1000 PB 8.1% must read 低估
// even when the row runs warm.
function chipForPct(pct: number | null, t: UiStrings): { cls: string; label: string } {
  if (pct == null) return { cls: "mid", label: t.chipMid };
  if (pct <= 20) return { cls: "low", label: t.chipLow };
  if (pct >= 80) return { cls: "high", label: t.chipHigh };
  return { cls: "mid", label: t.chipMid };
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
  const [state, setState] = useState<"idle" | "working" | "success" | "empty" | "error">("idle");
  const [rawRows, setRawRows] = useState<PageTable["rows"]>(table.rows);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [favs, setFavs] = useState<string[]>([]);
  const [authed, setAuthed] = useState(false);
  const [favNotice, setFavNotice] = useState<{ msg: string; upgrade: boolean } | null>(null);
  const authedRef = useRef(false);
  const [slots, setSlots] = useState(3);
  const [proSlots, setProSlots] = useState(5);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportMsg, setExportMsg] = useState("");
  const [alertEmails, setAlertEmails] = useState<Record<string, string>>({});
  const [alertBusy, setAlertBusy] = useState<Record<string, boolean>>({});
  const [alertMsgs, setAlertMsgs] = useState<Record<string, { msg: string; upgrade: boolean } | null>>({});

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
  useEffect(() => {
    let alive = true;
    setState("working");
    const dataset = { columns: table.columns, rows: table.rows, lastCheckedAt: table.lastCheckedAt };
    const run = capabilityRunners["valuation-query"];
    if (!contract || !run) {
      setRawRows(table.rows);
      setState("success");
      return () => { alive = false; };
    }
    run({ search: query, window: win }, { params: contract.params, dataset })
      .then((result) => {
        if (!alive) return;
        const rows = result.status === "success" ? result.table?.rows ?? [] : [];
        setRawRows(rows as unknown as PageTable["rows"]);
        setState(rows.length === 0 ? "empty" : "success");
      })
      .catch(() => {
        if (!alive) return;
        setRawRows([]);
        setState("empty");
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
    window
      .fetch("/api/auth/me", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then(async (me: { authenticated?: boolean; googleConfigured?: boolean } | null) => {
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
  }, []);

  // The compare ceiling comes from the plan the site serves, not a hardcode:
  // free renders compare_slots (3) and the interception names pro's 5
  // (pricing contract monetization/1.2, mon-accept-2).
  useEffect(() => {
    let alive = true;
    window
      .fetch("/api/pay/plan", { headers: { accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { plans?: Array<{ id?: string; limits?: { compare_slots?: number } }> } | null) => {
        if (!alive || !data?.plans) return;
        const free = data.plans.find((p) => p.id === "free");
        const pro = data.plans.find((p) => p.id === "pro");
        if (free?.limits?.compare_slots) setSlots(free.limits.compare_slots);
        if (pro?.limits?.compare_slots) setProSlots(pro.limits.compare_slots);
      })
      .catch(() => { /* contract defaults stand */ });
    return () => {
      alive = false;
    };
  }, []);

  function toggleFav(row: IndexRow) {
    const adding = !favs.includes(row.code);
    if (adding) {
      // 游客本地收藏不设上限（PRD：免登录本地保存）；登录云同步上限 5 只由服务端与前端共同执行。
      if (authedRef.current && favs.length >= 5) {
        setFavNotice({ msg: formatMessage(t.favCloudLimitFmt, { n: favs.length }), upgrade: true });
        return;
      }
    }
    const next = adding ? [...favs, row.code] : favs.filter((c) => c !== row.code);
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

  async function onExport() {
    if (exportBusy) return;
    setExportBusy(true);
    setExportMsg("");
    try {
      const res = await window.fetch("/api/export", { headers: { accept: "application/json" } });
      if (!res.ok) {
        let msg = "";
        try {
          const data = (await res.json()) as { message?: string };
          msg = data.message ?? "";
        } catch { /* non-JSON refusal */ }
        setExportMsg(msg || t.exportBlockedNote);
        trackEvent("export-blocked", { status: res.status });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "valuation-history.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setExportMsg(t.exportDoneNote);
      trackEvent("export-download", {});
    } catch {
      setExportMsg(t.exportBlockedNote);
    } finally {
      setExportBusy(false);
    }
  }

  async function onAlertSubmit(row: IndexRow) {
    const code = row.code;
    if (alertBusy[code]) return;
    const email = (alertEmails[code] ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAlertMsgs((prev) => ({ ...prev, [code]: { msg: t.alertInvalidEmail, upgrade: false } }));
      return;
    }
    setAlertBusy((prev) => ({ ...prev, [code]: true }));
    setAlertMsgs((prev) => ({ ...prev, [code]: null }));
    try {
      const res = await window.fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ email, code, metric: "pe" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (res.status === 402) {
        setAlertMsgs((prev) => ({ ...prev, [code]: { msg: data?.message ?? t.alertUpgradeNote, upgrade: true } }));
        trackEvent("alert-blocked", { code, status: 402 });
        return;
      }
      if (!res.ok || !data?.ok) {
        setAlertMsgs((prev) => ({ ...prev, [code]: { msg: data?.message ?? t.alertOfflineNote, upgrade: false } }));
        return;
      }
      setAlertMsgs((prev) => ({ ...prev, [code]: { msg: data.message ?? t.alertSavedNote, upgrade: false } }));
      trackEvent("alert-saved", { code });
    } catch {
      setAlertMsgs((prev) => ({ ...prev, [code]: { msg: t.alertOfflineNote, upgrade: false } }));
    } finally {
      setAlertBusy((prev) => ({ ...prev, [code]: false }));
    }
  }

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
    () => favs.slice(0, slots).map((code) => allRows.find((r) => r.code === code)).filter((r): r is IndexRow => Boolean(r)),
    [favs, allRows, slots],
  );

  const queryActive = query.trim().length > 0;

  return (
    <section
      id="valuation-table"
      className="tool"
      data-capability="valuation-query"
      data-operation="dataset-query"
      data-state={state}
      aria-label={t.toolTitleAria}
    >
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
        />
        <div className="wins" role="group" aria-label={t.windowLabel}>
          {WINDOWS.map((w) => {
            // The owner verifies one window at a time by hand; until a window's
            // percentiles are verified its button is disabled and labelled
            // 核验中 — never clickable only to answer —.
            const pending = w.value !== VERIFIED_WINDOW;
            return (
              <button
                key={w.value}
                type="button"
                className="win"
                data-window={w.value}
                aria-pressed={win === w.value}
                disabled={pending}
                title={pending ? t.windowPendingTitle : undefined}
                onClick={() => setWin(w.value)}
              >
                {t[w.labelKey]}
                {pending && <small className="win-pending">{t.windowPendingShort}</small>}
              </button>
            );
          })}
        </div>
        <div className="wins" role="group" aria-label={t.marketLabel}>
          {MARKETS.map((m) => (
            <button key={m.value} type="button" className="win" data-market={m.value} aria-pressed={market === m.value} onClick={() => setMarket(m.value)}>
              {t[m.labelKey]}
            </button>
          ))}
        </div>
      </div>

      <p className="toolnote" role="status">{t.windowNote}</p>
      {favNotice && (
        <p className="toolnote" role="status">
          {favNotice.msg} {favNotice.upgrade && <a className="qlink" href="/pricing/">{t.upgradeCta}</a>}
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

      <div className="tablewrap" data-jtbd-output>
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
                  tcls={tcls}
                  isFav={isFav}
                  isOpen={isOpen}
                  queryActive={queryActive}
                  pctOk={pctOk}
                  pbPctOk={pbPctOk}
                  onFav={() => toggleFav(row)}
                  onToggle={() => setExpanded(isOpen ? null : row.key)}
                  bandColor={bandColor}
                  alertEmail={alertEmails[row.code] ?? ""}
                  alertBusy={Boolean(alertBusy[row.code])}
                  alertMsg={alertMsgs[row.code] ?? null}
                  onAlertEmail={(value) => setAlertEmails((prev) => ({ ...prev, [row.code]: value }))}
                  onAlert={() => onAlertSubmit(row)}
                />
              );
            })}
          </tbody>
        </table>
      </div>

      {state === "empty" && (
        <div className="empty" role="status">
          <p>{t.emptyResult}</p>
          <p className="empty-sub">{t.psMissingNote}</p>
        </div>
      )}

      <div className="tool-actions">
        <button type="button" className="export-btn" data-export aria-label={t.exportAria} onClick={onExport} disabled={exportBusy}>
          {exportBusy ? t.exportWorking : t.exportCta}
        </button>
        <span className="toolnote-inline">{t.exportProNote}</span>
        {exportMsg && (
          <p className="toolnote" role="status">
            {exportMsg}
          </p>
        )}
      </div>

      {favs.length >= 2 && (
        <div className="compare-bar">
          <button type="button" className="win" aria-pressed={compareOpen} onClick={() => setCompareOpen(!compareOpen)}>
            {compareOpen ? t.compareHide : formatMessage(t.compareShowFmt, { n: Math.min(favs.length, slots), slots })}
          </button>
          {favs.length > slots && (
            <span className="toolnote-inline">
              {formatMessage(t.compareLimitFmt, { free: slots, next: slots + 1, pro: proSlots })}{" "}
              <a className="qlink" href="/pricing/">{t.upgradeCta}</a>
            </span>
          )}
        </div>
      )}
      {compareOpen && favRows.length >= 2 && (
        <div className="compare">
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
                  const peChip = chipForPct(row.pePct, t);
                  const pbChip = chipForPct(row.pbPct, t);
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
// plain-language read, the per-index alert entry, and the honest pending
// state of the 10-year chart).
function FragmentRow(props: {
  row: IndexRow;
  t: UiStrings;
  tcls: string;
  isFav: boolean;
  isOpen: boolean;
  queryActive: boolean;
  pctOk: boolean;
  pbPctOk: boolean;
  onFav: () => void;
  onToggle: () => void;
  bandColor: (pct: number) => string;
  alertEmail: string;
  alertBusy: boolean;
  alertMsg: { msg: string; upgrade: boolean } | null;
  onAlertEmail: (value: string) => void;
  onAlert: () => void;
}) {
  const { row, t, tcls, isFav, isOpen, queryActive, pctOk, pbPctOk, onFav, onToggle, bandColor, alertEmail, alertBusy, alertMsg, onAlertEmail, onAlert } = props;
  const peChip = chipForPct(row.pePct, t);
  const pbChip = chipForPct(row.pbPct, t);
  const pePct = row.pePct ?? 0;
  const below = (100 - pePct).toFixed(1);
  return (
    <>
      <tr className={`${queryActive ? "hit" : ""} ${isOpen ? "open" : ""} data-row`.trim() || undefined}>
        <td className="idx-td">
          <button type="button" className="fav" aria-pressed={isFav} aria-label={formatMessage(isFav ? t.favRemoveFmt : t.favAddFmt, { name: row.name })} onClick={onFav}>
            <span aria-hidden="true">{isFav ? "★" : "☆"}</span>
          </button>
          <button type="button" className="idx-btn" aria-expanded={isOpen} onClick={onToggle}>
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
      {isOpen && (
        <tr className="detail-row">
          <td colSpan={7}>
            <div className="detail">
              <div className="statcards">
                <div className="statcard">
                  <div className="statlabel">{t.detailPe}</div>
                  <div className="statvalue">{row.cells[1]}</div>
                  <div className="statmeta">{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</div>
                </div>
                <div className="statcard">
                  <div className="statlabel">{t.detailPb}</div>
                  <div className="statvalue">{row.cells[3]}</div>
                  <div className="statmeta">{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</div>
                </div>
                <div className="statcard">
                  <div className="statlabel">{t.detailPePct}</div>
                  <div className="statvalue">{row.cells[2]}</div>
                  <div className="statmeta">
                    <span className={`chip ${peChip.cls}`}>{peChip.label}</span>，{t.colTemp} {row.temp}
                  </div>
                </div>
              </div>
              <p className="plain-read">
                {formatMessage(t.plainReadFmt, { name: row.name, pePct: row.cells[2] ?? "—", below, pbPct: row.cells[4] ?? "—" })}
              </p>
              <div className="alert-strip" data-alert>
                <span className="alert-label">{t.alertLabel}</span>
                <input
                  type="email"
                  className="alert-email"
                  placeholder={t.alertEmailPlaceholder}
                  aria-label={formatMessage(t.alertEmailAriaFmt, { name: row.name })}
                  value={alertEmail}
                  onChange={(e) => onAlertEmail(e.target.value)}
                />
                <button
                  type="button"
                  className="alert-btn"
                  aria-label={formatMessage(t.alertBtnAriaFmt, { name: row.name })}
                  onClick={onAlert}
                  disabled={alertBusy}
                >
                  {alertBusy ? t.alertWorking : t.alertCta}
                </button>
                <span className="alert-note">{t.alertProNote}</span>
                {alertMsg && (
                  <p className="toolnote" role="status">
                    {alertMsg.msg} {alertMsg.upgrade && <a className="qlink" href="/pricing/">{t.upgradeCta}</a>}
                  </p>
                )}
              </div>
              <div className="trend">
                <div className="trend-state">{t.trendPending}</div>
                <p className="trend-note">{t.trendNote}</p>
                <p className="trend-source">{t.trendSource}</p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
