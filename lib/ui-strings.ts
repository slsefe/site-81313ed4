// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // chrome
  skipToContent: "跳到主要内容",
  navContact: "联系我们",
  signIn: "登录",
  signInUnavailable: "登录尚未开通",
  themeToDark: "切换到深色模式",
  themeToLight: "切换到浅色模式",
  themeDarkShort: "深色",
  themeLightShort: "浅色",
  footerTagline: "免费查宽基指数估值，数据日期印在页上。",
  footerCopyright: "版权所有",
  // home hero + status strip
  datemarkTop: "更新至",
  datemarkNote: "每周核验",
  stripLabel: "数据日与口径",
  stripDataDate: "数据日",
  stripDataDateHK: "港股数据日",
  stripMethodology: "口径",
  stripMethodValue: "总股本加权 PE-TTM 口径，分位取近10年样本",
  stripDualSource: "双源核对：两个公开来源互核，差异超1%当期停发",
  stripWeekly: "每周核验：每周六站长人工核对后发布",
  quietCtaTable: "查看最新估值表",
  quietCtaPro: "了解专业版",
  // valuation tool
  toolTitleAria: "估值总表",
  searchLabel: "搜索指数",
  searchPlaceholder: "输入指数名称或代码，如 沪深300",
  windowLabel: "分位时间窗",
  window1y: "近1年",
  window3y: "近3年",
  window5y: "近5年",
  window10y: "近10年",
  windowAll: "上市以来",
  marketLabel: "市场",
  marketAll: "全部",
  marketA: "A股",
  marketHK: "港股",
  colIndex: "指数",
  colPe: "市盈率 PE",
  colPePct: "PE 分位",
  colPb: "市净率 PB",
  colPbPct: "PB 分位",
  colPs: "市销率 PS",
  colTemp: "温度",
  caliberPe: "总股本加权 TTM",
  caliberPct10y: "近10年样本",
  sortToAsc: "按{col}升序排序",
  sortToDesc: "按{col}降序排序",
  chipLow: "低估",
  chipMid: "适中",
  chipHigh: "高估",
  tempExtremeCold: "极冷",
  tempCold: "偏冷",
  tempNormal: "正常",
  tempWarm: "偏热",
  tempExtremeHot: "极热",
  legendBands: "分位温度带：越冷越便宜，越暖越贵",
  legendChips: "徽章跟着每个分位数字走：≤20% 低估，≥80% 高估，其余适中",
  legendUpDown: "涨跌颜色：▲红涨 ▼绿跌（A股惯例，勿与分位色温混淆）",
  sumLowLabel: "低估",
  sumHighLabel: "高估",
  sumMidLabel: "适中",
  sumCountUnit: "只",
  sumMedianLabel: "PE分位中位数",
  psMissingShort: "本版未核验",
  psMissingNote: "市销率 PS 本版快照未核验（待双源核对后发布），显示为「—」。",
  windowNote: "站长每周人工核验分位窗口：近10年已核验直出；其余窗口（近5年/近3年/近1年/上市以来）正在核验，核验完成后免登录开放，不设登录墙、不分版本。",
  windowPendingShort: "核验中",
  windowPendingTitle: "该窗口的分位正在站长每周人工核验，核验完成后免登录开放",
  emptyResult: "没有收录这只指数。已收录沪深300、上证50、中证500、中证1000、创业板指、恒生指数等十只宽基。",
  resultCountFmt: "{n} 只指数",
  windowRequiredMsg: "请选择分位时间窗",
  tablenoteFmt: "人工核验 {checked}，A股数据日 {cn}，港股数据日 {hk}",
  favAddFmt: "把{name}加入收藏",
  favRemoveFmt: "把{name}移出收藏",
  favLocalNote: "收藏保存在本浏览器，免登录可用；登录后可跨设备同步（限 5 只）。",
  favUpgrade: "更多自选在专业版",
  favCloudLimitFmt: "登录云同步收藏上限 5 只，已存 {n} 只。",
  exportCta: "导出 CSV",
  exportProNote: "专业版每月 30 次",
  exportAria: "导出全部指数估值历史 CSV",
  exportWorking: "正在生成导出…",
  exportDoneNote: "已开始下载 CSV。",
  exportBlockedNote: "导出暂时不可用，请稍后再试。",
  alertLabel: "分位提醒（专业版）",
  alertCta: "设提醒",
  alertWorking: "保存中…",
  alertEmailPlaceholder: "接收提醒的邮箱",
  alertEmailAriaFmt: "{name}的分位提醒邮箱",
  alertBtnAriaFmt: "给{name}设分位提醒",
  alertProNote: "指数突破你设定的分位时邮件通知",
  alertInvalidEmail: "请先填写正确的邮箱地址",
  alertSavedNote: "提醒已保存，邮件通道接入后开始发送。",
  alertUpgradeNote: "分位提醒在专业版里（每账户 10 条）。",
  alertOfflineNote: "暂时无法保存提醒，请稍后再试。",
  tryTitle: "两项专业版权益，现在就能试",
  tryNote: "按免费版视角直接调用站内真实接口：未登录或免费账户点导出、设提醒，都会被专业版门槛如实拦下；支付通道接入前不收取任何费用。",
  tryUpgradeLink: "开通专业版后自动生效",
  alertDemoNote: "示例指数：沪深300",
  upgradeCta: "这些都在专业版里",
  detailOpenFmt: "查看{name}的估值详情",
  detailCloseFmt: "收起{name}的估值详情",
  detailPe: "市盈率 PE-TTM",
  detailPb: "市净率 PB",
  detailPePct: "PE 分位（近10年）",
  detailCaliber: "总股本加权 TTM",
  detailDataDateFmt: "数据日 {date}",
  detailProNote: "分位提醒、CSV 导出与每周估值周报邮件都在专业版里。",
  plainReadFmt: "{name}的PE分位是{pePct}，比近10年约{below}的交易日便宜；PB分位{pbPct}。两个指标一起看，判断以分位数为准。",
  trendPending: "走势积累中",
  trendNote: "近10年月频序列由站长人工回填后在此绘制；本版快照先发布当期分位，不放空图。",
  trendSource: "来源：公开渠道人工核验，频率为月频回填＋周频追加",
  compareShowFmt: "对比已收藏指数（{n}/{slots}）",
  compareHide: "收起对比",
  compareTitle: "已收藏指数对比",
  compareUpgrade: "同时对比 4 只及以上在专业版",
  compareLimitFmt: "免费版同屏对比 {free} 只，第 {next} 只起需要专业版（{pro} 只）。",
  // contact form
  formAria: "联系站长留言",
  contactHeading: "留言给站长",
  labelEmail: "你的邮箱",
  labelSubject: "主题",
  labelMessage: "留言内容",
  sendBtn: "发送留言",
  sendNotReadyFmt: "先填写{field}",
  sendingBtn: "发送中…",
  sentOk: "留言已发送。站长通常在一两个工作日内回复。",
  errEmail: "请填写正确的邮箱地址",
  errMessageLen: "请写清楚你看到的页面与数据（至少10字）",
  errMissingFmt: "待填写：{field}",
  sendFailed: "发送失败，请稍后再试；问题持续可通过页面底部信息联系我们。",
  quietToTable: "查看指数估值表",
  // pricing
  billingLabel: "计费周期",
  billingMonthly: "月付",
  billingAnnual: "年付",
  priceFree: "¥0",
  priceFreeUnit: "永久",
  priceFreeSub: "免登录即可使用",
  fmtPerMonth: "{price}/月",
  pricePro: "¥20",
  yearlyBillingNote: "按 ¥199/年 付款",
  monthlyEquivNote: "¥199 ÷ 12 ≈ ¥16.6/月",
  saveNote: "约省 17%",
  planBadge: "推荐",
  checkoutPending: "支付通道接入后即可开通",
  checkoutPendingCta: "支付通道正在接入，如有疑问请通过联系页咨询",
  payAlipayNote: "支持支付宝（通道办理中，暂不收取任何费用）",
  refundLinkText: "退款与取消说明",
  // legal pages
  docBack: "回到估值总表",
  docFaqHeading: "常见问答",
  // page figures
  captionHowto: "看估值和读行情一样，是每周买卖前的普通动作。",
  creditHowto: "图：Kabiur Rahman Riyad via Pexels",
  captionSource: "每个数字先过两遍再发布。",
  creditSource: "图：RDNE Stock project via Pexels",
  captionArchive: "更新记录一册一册归档，承诺才查得到。",
  creditArchive: "图：Zulfugar Karimov via Pexels",
  captionContact: "说清楚你看到的页面与数据，核对就快。",
  creditContact: "图：jessica olivella via Pexels",
  // pricing figures
  unitPerMonth: "/月",
  priceProYearly: "¥16.6",
  compareChecked: "额度核对",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
