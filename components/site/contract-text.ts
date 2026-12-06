// Render-time contract normalization (maker decision, 2026-11-29).
//
// The frozen copy (content/*.json), the route descriptions in the site
// config and the string catalog still carry the legacy USD amounts and an
// over-broad "all history windows" claim, while the contract prices are
// ¥0/¥20/¥199 and only the 10-year percentile window is verified. Those
// source lanes are write-protected for this patch, so every render path
// (markdown copy, comparison-table cells, meta descriptions, JSON-LD)
// normalizes exactly those strings here before they reach a page. No other
// wording is rewritten.
const CONTRACT_CNY: Record<string, string> = {
  "0": "¥0",
  "2.80": "¥20",
  "2.8": "¥20",
  "2.32": "¥16.6",
  "27.80": "¥199",
  "27.8": "¥199",
};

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
    .replace(/全部历史窗口/g, WINDOWS_CLAIM)
    // 分位口径（QA run_8fd54346，D05：页面不得写反或漏写事实）：分位 =
    // 更便宜交易日的占比。content/home.json 的示例句把 69.0% 分位写成了
    // 反方向的 31%（100−69.0），内容目录本次只读，按既有做法在渲染时归一，
    // 与组件详情卡的 plain-read、FAQ、徽章同一口径。
    .replace("过去约31%的交易日比这个数字便宜", "过去约69.0%的交易日比这个数字便宜")
    .replace(/\$(\d+(?:\.\d+)?)/g, (raw: string, amount: string) => CONTRACT_CNY[amount] ?? raw);
}

// JSON-LD: the same normalization for every string, plus Offer nodes restated
// in contract CNY (priceCurrency CNY, ¥ amounts without the symbol), so the
// structured data agrees with the rendered prices.
export function normalizeContractSchema(value: unknown): unknown {
  if (typeof value === "string") return normalizeContractText(value);
  if (Array.isArray(value)) return value.map(normalizeContractSchema);
  if (!value || typeof value !== "object") return value;
  const node: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    node[key] = normalizeContractSchema(child);
  }
  const type = node["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.includes("Offer")) {
    if (typeof node.price === "string") {
      const yuan = CONTRACT_CNY[node.price];
      if (yuan) node.price = yuan.slice(1);
    }
    if (node.priceCurrency === "USD") node.priceCurrency = "CNY";
  }
  return node;
}
