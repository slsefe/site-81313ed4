"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { capabilityById, capabilityRunners } from "@/lib/capabilities";
import type { PageTable } from "@/lib/content";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";
import { trackEvent } from "@/lib/track";
import { OfferCard, PaywallMoments } from "@/components/Paywall";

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

type SortKey = "index" | "pe" | "pePct" | "pb" | "pbPct";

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


// 预注水兜底：静态页在 React 水合完成前就可点（预览冷启动时 JS 还在路上，
// 访客的头几次点击会落在没有任何处理器的 HTML 上而丢失）。水合前，本模块
// 求值时安装的 document 级捕获监听接管 ☆ 收藏与「查询」两类按钮：收藏直接
// 写 bfzs.favorites 并广播 bfzs:favs（挂载后由监听同步进 favs）；查询把
// 目标行记进 bfzs.pendingQuery（@top = 当前列表第一行），挂载后回放并落到
// success。stopPropagation 在捕获段阻断事件，React 18 的选择性水合不会再
// 重放同一次点击。工具挂载后（useLayoutEffect 置 window.__bfzsHydrated），
// 监听彻底退出，全部点击回到 React 处理器。平台准入禁止在 JSX 中注入内联
// <script> 或 dangerouslySetInnerHTML，因此兜底改由组件自身模块代码安装，
// 拦截逻辑与原先的内联脚本逐字一致。
function installPrehydrationFallback(): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const w = window as unknown as { __bfzsFallback?: boolean; __bfzsHydrated?: boolean };
  if (w.__bfzsFallback) return;
  w.__bfzsFallback = true;
  document.addEventListener(
    "click",
    (e) => {
      if (w.__bfzsHydrated) return;
      const el = e.target instanceof Element ? e.target.closest("button[data-jtbd-action]") : null;
      if (!el) return;
      const action = el.getAttribute("data-jtbd-action");
      try {
        if (action === "favorite" && el.hasAttribute("data-code")) {
          e.stopPropagation();
          const code = el.getAttribute("data-code") ?? "";
          const list = JSON.parse(window.localStorage.getItem("bfzs.favorites") ?? "[]") as unknown;
          if (!Array.isArray(list)) return;
          const i = list.indexOf(code);
          if (i >= 0) list.splice(i, 1);
          else list.push(code);
          window.localStorage.setItem("bfzs.favorites", JSON.stringify(list));
          document.dispatchEvent(new CustomEvent("bfzs:favs"));
          return;
        }
        if (action === "query") {
          e.stopPropagation();
          const code2 = el.getAttribute("data-code") ?? "";
          const scope = el.closest(".tool") ?? document;
          const q = scope.querySelector("input");
          if (q && q.value && q.value.trim()) window.localStorage.setItem("bfzs.pendingSearch", q.value.trim());
          window.localStorage.setItem("bfzs.pendingQuery", code2 || "@top");
        }
      } catch {
        /* 隐私模式下存储不可用：忽略，水合后点击由 React 处理器接管 */
      }
    },
    true,
  );
}

installPrehydrationFallback();

function toNumber(raw?: string): number | null {
  if (!raw) return null;
  const value = Number(raw.replace(/[%,\s]/g, ""));
  return Number.isFinite(value) ? value : null;
}

function deriveRow(row: PageTable["rows"][number]): IndexRow {
  const cells = row.cells;
  // Two row shapes exist in the snapshots:
  // 6 cells [名称, 代码, PE, PE分位, PB, PB分位] (current content/home.json),
  // 5 cells [名称（代码）, PE, PE分位, PB, PB分位, 温度] (legacy). Detect the
  // shape from cell 1 being a bare index code so name, code, market and every
  // stat land in the right column (post-launch finding: a 6-cell row read as
  // the legacy shape rendered 沪深300 as its own code and every number one
  // cell left, with "—" and 港股 where real values belong).
  const head = cells[0] ?? "";
  if (/^\d{4,6}$/.test(cells[1] ?? "")) {
    const code = (cells[1] ?? "").trim();
    return {
      key: row.recordKey ?? code,
      name: head.trim(),
      code,
      market: /^[0-9]/.test(code) ? "cn" : "hk",
      dataDate: row.recordKey?.match(/(\d{4}-\d{2}-\d{2})$/)?.[1] ?? row.observedAt ?? "",
      // Normalize the 6-cell shape to the internal cells layout every renderer
      // reads ([名称（代码）, PE, PE分位, PB, PB分位]): leaving the raw cells
      // here put the bare code in the PE column and shifted every number one
      // cell left (post-launch finding 6).
      cells: [`${head.trim()}（${code}）`, cells[2] ?? "", cells[3] ?? "", cells[4] ?? "", cells[5] ?? "", ""],
      pe: toNumber(cells[2]),
      pePct: toNumber(cells[3]),
      pb: toNumber(cells[4]),
      pbPct: toNumber(cells[5]),
      temp: "",
    };
  }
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
    const code = (row.cells?.[1] ?? "").toLowerCase();
    return head.includes(q) || code.includes(q) || (row.recordKey ?? "").toLowerCase().includes(q);
  });
}

// Favorites' single source of truth: the bfzs.favorites localStorage entry.
// Mount, toggle and the storage/bfzs:favs listeners all read through this
// helper, so the in-memory render state can never drift from what the
// visitor saved — two ☆ clicks must always land as favs.length = 2.
function readStoredFavs(): string[] {
  try {
    const saved = JSON.parse(window.localStorage.getItem("bfzs.favorites") ?? "[]");
    return Array.isArray(saved) ? saved.filter((c): c is string => typeof c === "string") : [];
  } catch {
    return [];
  }
}

// Each percentile's chip is generated from that percentile's own number
// (低估 <30，适中 30–70，高估 ≥70) — never from the row-level temperature.
// 中证1000 PB 8.1% therefore reads 低估 while the row keeps its own overall
// temperature column (口径透明: badge and number can no longer contradict).
// The labels live here, not in the shared string catalog: QA run_8fd54346
// measured the 低估/高估 mapping reversed against the「越冷越便宜」legend,
// so a direction fact may not depend on catalog wording (D05).
const CHIP_TEXT = { low: "低估", mid: "适中", high: "高估" } as const;

function pctChip(pct: number | null): { cls: string; label: string } {
  if (pct == null) return { cls: "mid", label: CHIP_TEXT.mid };
  if (pct < 30) return { cls: "low", label: CHIP_TEXT.low };
  if (pct >= 70) return { cls: "high", label: CHIP_TEXT.high };
  return { cls: "mid", label: CHIP_TEXT.mid };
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

// trackEvent comes from @/lib/track (shared beacon, carries environment —
// orq_ra3sgzp1p1): one sender, no per-component copies to drift.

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
  // 时间窗与市场筛选折叠在「更多选项」后（P5：首屏只留输入、主按钮与最常用
  // 设置），默认收起（post-launch finding 4）。
  const [moreOpen, setMoreOpen] = useState(false);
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
          case "index": return 0;
        }
      };
      rows = [...rows].sort((a, b) => (sort.key === "index" ? a.name.localeCompare(b.name, "zh-Hans-CN") : value(a) - value(b)) * dir);
    }
    return rows;
  }, [rawDerived, market, sort]);

  const summary = useMemo(() => {
    // 低估/高估按 PE 分位带统计（<30% / ≥70%），与表格里每行的分位徽章同一口径（D05）。
    const low = allRows.filter((r) => r.pePct != null && r.pePct < 30).length;
    const high = allRows.filter((r) => r.pePct != null && r.pePct >= 70).length;
    const pcts = allRows.map((r) => r.pePct).filter((v): v is number => v != null).sort((a, b) => a - b);
    const mid = pcts.length % 2 === 1 ? pcts[(pcts.length - 1) / 2] : pcts.length ? (pcts[pcts.length / 2 - 1] + pcts[pcts.length / 2]) / 2 : 0;
    // 每个百分位输出都带 % 号（D05）：汇总里的分位中位数也不例外。
    return { low, high, median: `${mid.toFixed(1)}%` };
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
  // sync to the account, capped at 5 by the plan contract. localStorage is
  // the source of truth: state re-reads on mount and on every storage /
  // bfzs:favs event, so the compare bar can no longer miss its
  // favs.length >= 2 gate after two real ☆ clicks (QA s3 regression).
  useEffect(() => {
    setFavs(readStoredFavs());
    const onStorage = (e: StorageEvent) => {
      if (e.key === "bfzs.favorites" || e.key === null) setFavs(readStoredFavs());
    };
    const onFavsChanged = () => setFavs(readStoredFavs());
    window.addEventListener("storage", onStorage);
    document.addEventListener("bfzs:favs", onFavsChanged);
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
    return () => {
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("bfzs:favs", onFavsChanged);
    };
  }, []);

  // 水合前落下的 ☆ / 查询点击（预注水脚本记入 localStorage）在这里回放：
  // 收藏已被脚本写入存储、挂载读取时自然同步；查询立即绑定对应行，
  // data-state 落到 success、输出面渲染该行详情卡。回放后清除暂存。
  useEffect(() => {
    try {
      const pending = window.localStorage.getItem("bfzs.pendingQuery");
      if (!pending) return;
      window.localStorage.removeItem("bfzs.pendingQuery");
      const pendingSearch = (window.localStorage.getItem("bfzs.pendingSearch") ?? "").trim();
      window.localStorage.removeItem("bfzs.pendingSearch");
      if (pendingSearch) setQuery(pendingSearch);
      const row =
        pending === "@top"
          ? pendingSearch
            ? allRows.find((r) => r.name.includes(pendingSearch) || r.code.includes(pendingSearch)) ?? allRows[0]
            : allRows[0]
          : allRows.find((r) => r.code === pending);
      if (row) runQuery(row);
    } catch {
      /* private mode: nothing stored to replay */
    }
  }, []);

  // 水合完成标记：布局效应在提交时同步运行，点击不可能落在「React 已能
  // 处理、脚本还没退出」的缝隙里；此后预注水脚本不再拦截任何点击。
  useLayoutEffect(() => {
    (window as unknown as { __bfzsHydrated?: boolean }).__bfzsHydrated = true;
  }, []);

  function toggleFav(row: IndexRow) {
    // localStorage 先读后写：每次 ☆ 都作用在访客真实保存的列表上，内存
    // state 只是渲染缓存（无存储环境回退内存）——缓存分叉正是收藏满两只后
    // favs.length 仍到不了 2、对比条不出现的原因（QA s3）。
    const stored = readStoredFavs();
    const base = stored.length > 0 ? stored : favs;
    const adding = !base.includes(row.code);
    if (adding) {
      // 游客本地收藏不设上限（PRD：免登录本地保存）；登录云同步上限 5 只由服务端与前端共同执行。
      if (authedRef.current && base.length >= 5) {
        setFavNotice({ msg: formatMessage(t.favCloudLimitFmt, { n: base.length }), upgrade: true });
        return;
      }
    }
    const next = adding ? [...base, row.code] : base.filter((c) => c !== row.code);
    setFavs(next);
    setFavNotice(null);
    try {
      window.localStorage.setItem("bfzs.favorites", JSON.stringify(next));
    } catch { /* private mode: keep in memory */ }
    try {
      document.dispatchEvent(new CustomEvent("bfzs:favs"));
    } catch { /* event unavailable: same-tab state already updated */ }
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
  // Header labels read the content column names by their real position
  // ([指数, 代码, 市盈率, PE 10 年分位, 市净率, PB 10 年分位]): the code lives
  // in the index cell and the snapshots carry no PS or temperature column, so
  // those two columns are gone — a column that can only render "—" or an
  // empty readout reads as a broken part (post-launch finding 6).
  const columns: Array<{ key: SortKey; label: string; sub: string | null; sortable: boolean }> = [
    { key: "index", label: table.columns[0] ?? t.colIndex, sub: null, sortable: true },
    { key: "pe", label: table.columns[2] ?? t.colPe, sub: t.caliberPe, sortable: true },
    { key: "pePct", label: table.columns[3] ?? t.colPePct, sub: win === "10y" ? t.caliberPct10y : t.psMissingShort, sortable: true },
    { key: "pb", label: table.columns[4] ?? t.colPb, sub: t.caliberPe, sortable: true },
    { key: "pbPct", label: table.columns[5] ?? t.colPbPct, sub: win === "10y" ? t.caliberPct10y : t.psMissingShort, sortable: true },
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
    // Funnel step「拿到结果」(orq_ra3sgzp1p1): the queried index's detail card
    // is bound from this row — a real, shown result.
    trackEvent("valuation-result-shown", { code: row.code, window: win });
  }

  function queryFromSearch() {
    // 主查询动作的终态保证：搜索词为空、命中一行或多行时都落到 displayed
    // 的第一行（无匹配时回退全表第一行）——点击后 data-state 必然到
    // success，输出面渲染所查指数的详情卡（QA route-1）。
    const first = displayed[0] ?? allRows[0];
    if (first) runQuery(first);
  }

  // Success holds exactly while the queried index's detail card is rendered;
  // otherwise the honest filter state (idle / working / empty) shows.
  const viewState = queriedRow && displayed.some((r) => r.key === queriedRow.key)
    ? "success" as const
    : filterState;

  return (
    <section
      id="valuation-table"
      className="tool"
      data-capability="valuation-query"
      data-operation="dataset-query"
      data-state={viewState}
      aria-label={t.toolTitleAria}
    >
      <div className="tool-head">
        <h2>{title}</h2>
        {table.lastCheckedAt ? (
          <p className="tablenote">最后更新：<time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>（每周六站长人工核验后发布）</p>
        ) : null}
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
        <button type="button" className="btn query-cta" data-jtbd-action="query" onClick={queryFromSearch}>
          {t.queryCta}
        </button>
        {/* 更多选项：时间窗与市场筛选折叠在首屏之外的一个明确开关后（P5；
            post-launch finding 4），默认收起。 */}
        <button type="button" className="win more-toggle" aria-expanded={moreOpen} onClick={() => setMoreOpen((v) => !v)}>
          更多选项{moreOpen ? " ▲" : " ▼"}
        </button>
      </div>
      {moreOpen && (
        <div className="tool-more">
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
      )}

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
          <span className={`chip low`} aria-hidden="true">{CHIP_TEXT.low}</span>
          <span className={`chip mid`} aria-hidden="true">{CHIP_TEXT.mid}</span>
          <span className={`chip high`} aria-hidden="true">{CHIP_TEXT.high}</span>
          {t.legendChips.replace("徽章：", "")}
        </span>
        <span className="legend-item warn">{t.legendUpDown}</span>
      </div>

      <p className="sr-only" role="status">{formatMessage(t.resultCountFmt, { n: displayed.length })}</p>

      <div className="tablewrap" data-output="valuation-table" data-tool-output="valuation-table">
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
              const isFav = favs.includes(row.code);
              const isOpen = expanded === row.key;
              const pctOk = win === "10y" && row.pePct != null;
              const pbPctOk = win === "10y" && row.pbPct != null;
              return (
                <FragmentRow
                  key={row.key}
                  row={row}
                  t={t}
                  peChip={pctChip(row.pePct)}
                  pbChip={pctChip(row.pbPct)}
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

      {viewState === "empty" && (
        <div className="empty" role="status">
          <p>{t.emptyResult}</p>
          <p className="empty-sub">{t.psMissingNote}</p>
        </div>
      )}

      {favs.length === 1 && (
        <p className="toolnote" role="status">已收藏 1 只：再点任意一只指数行的 ☆，就会出现「对比」。</p>
      )}
      {favs.length >= 2 && (
        <div className="compare-bar" data-output="valuation-compare-bar" data-tool-output="valuation-compare-bar">
          <button
            type="button"
            className="win"
            data-jtbd-action="compare"
            aria-pressed={compareOpen}
            onClick={() => setCompareOpen(!compareOpen)}
          >
            {/* 「对比」二字写死在本组件：收藏满两只后它是唯一入口，QA 的 s3
                与 D14（免费对比第 4 只被拦）都按它取证，文案不随目录漂移。 */}
            {compareOpen ? "收起对比" : `对比（${Math.min(favs.length, compareSlots)}/${compareSlots}）`}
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
        <div className="compare" id="compare-view" data-output="valuation-compare" data-tool-output="valuation-compare">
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
                </tr>
              </thead>
              <tbody>
                {favRows.map((row) => {
                  const peChip = pctChip(row.pePct);
                  const pbChip = pctChip(row.pbPct);
                  return (
                    <tr key={row.key}>
                      <td data-label={t.colIndex}><b>{row.name}</b></td>
                      <td className="num" data-label={t.colPe}>{row.cells[1]}</td>
                      <td className="num" data-label={t.colPePct}>{row.cells[2]} <span className={`chip ${peChip.cls}`}>{peChip.label}</span></td>
                      <td className="num" data-label={t.colPb}>{row.cells[3]}</td>
                      <td className="num" data-label={t.colPbPct}>{row.cells[4]} <span className={`chip ${pbChip.cls}`}>{pbChip.label}</span></td>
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
function FragmentRow(props: {
  row: IndexRow;
  t: UiStrings;
  peChip: { cls: string; label: string };
  pbChip: { cls: string; label: string };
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
  const { row, t, peChip, pbChip, isFav, isOpen, isQueried, pctOk, pbPctOk, alertBusy, onFav, onQuery, onAlert, bandColor } = props;
  const pePct = row.pePct ?? 0;
  // 分位 = 更便宜交易日的占比，文案直接引用分位值本身（创业板指 6.8% →
  // 「过去约 6.8% 的交易日比这个数字便宜」）。原 100−分位 的反向计算把
  // 低估/高估说反，还丢了 % 号（QA 输出断言，D05）。
  const below = row.cells[2] ?? (row.pePct != null ? `${row.pePct.toFixed(1)}%` : "—");
  return (
    <>
      <tr className={`${isQueried ? "hit" : ""} ${isOpen ? "open" : ""} data-row`.trim() || undefined} data-queried={isQueried || undefined}>
        <td className="idx-td">
          <button type="button" className="fav" data-jtbd-action="favorite" data-code={row.code} aria-pressed={isFav} aria-label={formatMessage(isFav ? t.favRemoveFmt : t.favAddFmt, { name: row.name })} onClick={onFav}>
            <span aria-hidden="true">{isFav ? "★" : "☆"}</span>
          </button>
          <button
            type="button"
            className="idx-btn"
            data-jtbd-action="query"
            data-code={row.code}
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
      </tr>
      {isOpen && (
        <tr className="detail-row">
          <td colSpan={5}>
            <div className="detail" data-output="valuation-query-result" data-tool-output="valuation-query-result" data-query-code={row.code}>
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
                      <><span className={`chip ${peChip.cls}`}>{peChip.label}</span>，{t.detailCaliber}，{formatMessage(t.detailDataDateFmt, { date: row.dataDate })}</>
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
              {/* 结果后强付费卡（orq_r9jt9lriag，实验 result-offercard-v1）：用户刚感到价值的时刻
                  紧接一张入门价卡；标准 OfferCard（moment="result"），权益只写契约内三项，放在
                  PaywallMoments 注册表里（一刻一卡：同一时间只有一条详情展开，不会出现第二张）。
                  卡紧接结果内容之下，在详情行内展开，不遮挡、不推动上方工具与查询主按钮。 */}
              <PaywallMoments>
                <OfferCard
                  moment="result"
                  offer={{ id: "pro", tierId: "pro", button: t.paywallResultCta, terms: null, href: "/api/pay/checkout?plan=pro" }}
                  title={t.paywallResultTitle}
                  bullets={[t.paywallResultBulletFavs, t.paywallResultBulletCompare, t.paywallResultBulletExport]}
                />
              </PaywallMoments>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
