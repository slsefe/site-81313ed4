"use client";
import { useState } from "react";
import { formatMessage, type UiStrings } from "@/lib/ui-strings";

// The pricing page's honest entitlement surface (done-criteria D09/D11,
// pricing contract mon-accept-2): the two paid actions a visitor can execute
// while the payment channel is not connected — export and a percentile
// alert. Each control calls the site's real endpoint, so a signed-out or
// free visitor sees the very interception the tool shows (never a silent
// drop, never a purchase flow), and nothing here ever charges anyone.
export default function PlanTryStrip({ strings: t }: { strings: UiStrings }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"" | "export" | "alert">("");
  const [msg, setMsg] = useState("");
  const [upgrade, setUpgrade] = useState(false);

  async function onExport() {
    if (busy) return;
    setBusy("export");
    setMsg("");
    try {
      const res = await window.fetch("/api/export", { headers: { accept: "application/json" } });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: string } | null;
        setMsg(data?.message ?? t.exportBlockedNote);
        setUpgrade(res.status === 401 || res.status === 402);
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
      setMsg(t.exportDoneNote);
      setUpgrade(false);
    } catch {
      setMsg(t.exportBlockedNote);
      setUpgrade(false);
    } finally {
      setBusy("");
    }
  }

  async function onAlert() {
    if (busy) return;
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setMsg(t.alertInvalidEmail);
      setUpgrade(false);
      return;
    }
    setBusy("alert");
    setMsg("");
    try {
      const res = await window.fetch("/api/alerts", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ email: value, code: "000300", metric: "pe" }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      setMsg(data?.message ?? (res.ok ? t.alertSavedNote : t.alertOfflineNote));
      setUpgrade(res.status === 402);
    } catch {
      setMsg(t.alertOfflineNote);
      setUpgrade(false);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="plan-try">
      <p className="plan-try-title">{t.tryTitle}</p>
      <p className="plan-try-note">{t.tryNote}</p>
      <div className="plan-try-row">
        <button
          type="button"
          className="export-btn"
          data-export
          aria-label={t.exportAria}
          onClick={onExport}
          disabled={busy === "export"}
        >
          {busy === "export" ? t.exportWorking : t.exportCta}
        </button>
        <span className="toolnote-inline">{t.exportProNote}</span>
      </div>
      <div className="plan-try-row">
        <label className="sr-only" htmlFor="try-alert-email">{t.alertEmailPlaceholder}</label>
        <input
          id="try-alert-email"
          className="alert-email"
          type="email"
          autoComplete="email"
          placeholder={t.alertEmailPlaceholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button
          type="button"
          className="export-btn"
          data-alert
          aria-label={formatMessage(t.alertBtnAriaFmt, { name: "沪深300" })}
          onClick={onAlert}
          disabled={busy === "alert"}
        >
          {busy === "alert" ? t.alertWorking : t.alertCta}
        </button>
        <span className="toolnote-inline">
          {t.alertProNote} · {t.alertDemoNote}
        </span>
      </div>
      {msg && (
        <p className="toolnote" role="status">
          {msg} {upgrade && <a className="qlink" href="#plans">{t.tryUpgradeLink}</a>}
        </p>
      )}
    </div>
  );
}
