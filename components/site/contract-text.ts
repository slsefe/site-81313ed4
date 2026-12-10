// Render-time contract normalization (maker decision, 2026-11-29; USD
// contract confirmed by the pricing-contract copy check, 2026-12-10).
//
// The approved pricing contract sells $0 / $2.80/月 / $27.80/年 (about
// $2.32/月 billed yearly). The copy now carries those amounts verbatim
// in content/*.json, lib/site-config.json and lib/ui-strings.ts, so nothing
// here may rewrite a price or a currency. What remains is the percentile-
// window claim: lanes written before the weekly-verification cadence (the
// tool summary in lib/capabilities.ts, surfaced through /llms.txt) still say
// "近1/3/5/10年与上市以来", while only the 10-year window is verified.
// Render paths normalize exactly that claim here; no other wording is
// rewritten.

export const WINDOWS_CLAIM = "近10年可查，近5/3/1年与上市以来每周核验陆续开放（当前核验中）";

export function normalizeContractText(text: string): string {
  if (!text) return text;
  return text
    .replace(/近1\/3\/5\/10年与上市以来的全部历史百分位窗口/g, WINDOWS_CLAIM)
    .replace(/近1年\/3年\/5年\/10年与上市以来的全部历史百分位窗口/g, WINDOWS_CLAIM)
    .replace(/近1\/3\/5\/10年与上市以来/g, WINDOWS_CLAIM)
    .replace(/近1年\/3年\/5年\/10年与上市以来/g, WINDOWS_CLAIM)
    .replace(/近1年、3年、5年、10年与上市以来/g, WINDOWS_CLAIM)
    .replace(/全部历史窗口免登录可切换/g, WINDOWS_CLAIM)
    .replace(/全部历史百分位窗口/g, WINDOWS_CLAIM)
    .replace(/全部历史窗口/g, WINDOWS_CLAIM);
}

// JSON-LD: the same normalization for every string. Prices are not touched:
// the contract's USD amounts live in the copy and the schema as written.

export function normalizeContractSchema(value: unknown): unknown {
  if (typeof value === "string") return normalizeContractText(value);
  if (Array.isArray(value)) return value.map(normalizeContractSchema);
  if (!value || typeof value !== "object") return value;
  const node: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    node[key] = normalizeContractSchema(child);
  }
  return node;
}
