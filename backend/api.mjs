// This site's own API, served by the Worker (worker.mjs routes /api/* here).
// Written against .shipsite/plan/backend-contract.md:
//   POST /api/_site/contact     contact form → shipsite_contact_messages
//   POST /api/_site/events      first-party usage events → site_events
//   GET  /api/auth/me           session state for the chrome and the tool
//   GET  /api/auth/google/start Google OAuth (人话 page while not configured)
//   GET  /api/auth/google/callback
//   GET|POST /api/auth/logout
//   GET|PUT /api/favorites      cloud watchlist, 5 codes on the free plan
//   GET  /api/entitlements      the signed-in account's plan limits
//   GET  /api/pay/plan          the three tiers and their contract limits
//   /api/pay/checkout|return|portal|webhook   payments not connected yet:
//                               a browser gets a plain-language page, a JSON
//                               client gets 503 payments_not_connected.
//
// Rate limiting lives in this Worker (in-memory per isolate), per contract.

const SESSION_COOKIE = "sid";
const OAUTH_STATE_COOKIE = "oauth_state";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// The canonical covered indices — mirrors content/home.json's table codes.
const INDEX_CODES = ["000300", "000905", "000016", "399001", "399006", "000688", "000906", "000852", "HSI", "HSTECH"];

// The pricing contract (.shipsite/plan/pricing.md, monetization/1.2): prices
// are shown in CNY on the site; price_usd is the contract's own field.
const PLANS = [
  {
    id: "free",
    name: "免费版",
    billing_period: "none",
    price: 0,
    price_usd: 0,
    checkout: "disabled",
    limits: { indices: 10, history_windows: "全部", favorites_per_account: 5, alerts_per_account: 0, export_downloads_per_month: 0, compare_slots: 3 },
  },
  {
    id: "pro",
    name: "专业版",
    billing_period: "month",
    price: 20,
    price_usd: 2.8,
    most_popular: true,
    checkout: "enabled",
    payments_connected: false,
    limits: { indices: 10, history_windows: "全部", favorites_per_account: 50, alerts_per_account: 10, export_downloads_per_month: 30, compare_slots: 5 },
  },
  {
    id: "pro-annual",
    name: "专业版",
    billing_period: "year",
    annual_of: "pro",
    price: 199,
    price_usd: 27.8,
    checkout: "enabled",
    payments_connected: false,
    limits: { indices: 10, history_windows: "全部", favorites_per_account: 50, alerts_per_account: 10, export_downloads_per_month: 30, compare_slots: 5 },
  },
];

function limitsFor(tier) {
  const plan = tier === "pro" ? PLANS[1] : PLANS[0];
  return {
    tier: plan.id,
    indices: plan.limits.indices,
    favorites_max: plan.limits.favorites_per_account,
    compare_slots: plan.limits.compare_slots,
    alerts_per_account: plan.limits.alerts_per_account,
    export_downloads_per_month: plan.limits.export_downloads_per_month,
    export_enabled: plan.limits.export_downloads_per_month > 0,
    billing_period: plan.billing_period,
  };
}

function hexId(bytes) {
  const raw = new Uint8Array(bytes);
  crypto.getRandomValues(raw);
  return Array.from(raw, (b) => b.toString(16).padStart(2, "0")).join("");
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function isBrowserNavigation(request) {
  const dest = request.headers.get("sec-fetch-dest");
  if (dest) return dest === "document";
  const accept = request.headers.get("accept") ?? "";
  return accept.includes("text/html");
}

// A plain-language page a visitor can read (never raw JSON for an entry the
// chrome or pricing page links to).
function htmlPage(title, paragraphs, status = 200, links = [["返回首页", "/"]]) {
  const linkHtml = links
    .map(([label, href]) => `<p><a href="${href}" style="display:inline-block;padding:12px 20px;border:1px solid #9aa8a0;border-radius:8px;color:#0a5748;text-decoration:none">${label}</a></p>`)
    .join("\n");
  const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}｜宽基指数基金数据网站</title><meta name="robots" content="noindex"></head><body style="font-family:system-ui,-apple-system,'PingFang SC','Microsoft YaHei',sans-serif;margin:0;background:#f6f8f6;color:#1c2a26"><main style="max-width:560px;margin:12vh auto;padding:0 20px"><h1 style="font-size:24px;margin:0 0 16px">${title}</h1>${paragraphs.map((p) => `<p style="line-height:1.7;color:#43544e">${p}</p>`).join("\n")}${linkHtml}</main></body></html>`;
  return new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

function secureHeaders(env) {
  const preview = env.SHIPSITE_ENVIRONMENT === "preview";
  const headers = {
    "Content-Security-Policy": "base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self' https://accounts.google.com",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  };
  if (preview) headers["X-Robots-Tag"] = "noindex, nofollow";
  else headers["X-Frame-Options"] = "DENY";
  return headers;
}

function seal(response, env, extra = {}) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(secureHeaders(env))) headers.set(key, value);
  for (const [key, value] of Object.entries(extra)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

async function readJson(request, maxBytes = 20000) {
  try {
    const raw = await request.text();
    if (raw.length > maxBytes) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function parseCookies(request) {
  const header = request.headers.get("cookie") ?? "";
  const jar = {};
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    jar[part.slice(0, eq).trim()] = part.slice(eq + 1).trim();
  }
  return jar;
}

function sessionCookie(value, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

const rateBuckets = new Map();
function allowRate(key, limit, windowMs) {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.reset) {
    rateBuckets.set(key, { count: 1, reset: now + windowMs });
    if (rateBuckets.size > 5000) rateBuckets.clear();
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

function clientIp(request) {
  return request.headers.get("cf-connecting-ip") ?? "unknown";
}

async function sessionUser(env, request) {
  const sid = parseCookies(request)[SESSION_COOKIE];
  if (!sid || !env.DB) return null;
  const row = await env.DB
    .prepare(
      "SELECT u.user_id, u.email, u.tier, u.billing_period, s.expires_at FROM sessions s JOIN users u ON u.user_id = s.user_id WHERE s.session_id = ?1 LIMIT 1"
    )
    .bind(sid)
    .first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE session_id = ?1").bind(sid).run();
    return null;
  }
  return row;
}

async function favoriteCodes(env, userId) {
  const result = await env.DB
    .prepare("SELECT code, added_at FROM favorites WHERE user_id = ?1 ORDER BY added_at ASC")
    .bind(userId)
    .all();
  return (result.results ?? []).map((row) => ({ code: row.code, added_at: row.added_at }));
}

function googleConfigured(env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

async function handleMe(request, env) {
  const configured = googleConfigured(env);
  const user = configured ? await sessionUser(env, request) : null;
  if (!user) {
    return json({ authenticated: false, googleConfigured: configured, user: null, favorites: [], entitlement: { ...limitsFor("free"), subscription_status: "none" } });
  }
  const favorites = await favoriteCodes(env, user.user_id);
  const entitlement = {
    ...limitsFor(user.tier === "pro" ? "pro" : "free"),
    billing_period: user.billing_period,
    subscription_status: user.tier === "pro" ? "active" : "none",
  };
  return json({
    authenticated: true,
    googleConfigured: configured,
    user: { email: user.email },
    favorites: favorites.map((f) => f.code),
    entitlement,
  });
}

async function handleFavoritesGet(request, env) {
  const user = await sessionUser(env, request);
  if (!user) return json({ ok: false, error: "auth_required" }, 401);
  const favorites = await favoriteCodes(env, user.user_id);
  return json({ ok: true, codes: favorites.map((f) => f.code), favorites, favorites_max: limitsFor(user.tier === "pro" ? "pro" : "free").favorites_max });
}

async function handleFavoritesPut(request, env) {
  const user = await sessionUser(env, request);
  if (!user) return json({ ok: false, error: "auth_required" }, 401);
  const body = await readJson(request);
  if (!body || !Array.isArray(body.codes) || body.codes.some((code) => typeof code !== "string")) {
    return json({ ok: false, error: "invalid_codes" }, 400);
  }
  const codes = Array.from(new Set(body.codes.map((code) => code.trim()).filter(Boolean)));
  const max = limitsFor(user.tier === "pro" ? "pro" : "free").favorites_max;
  if (codes.length > max) return json({ ok: false, error: "favorites_limit", message: `自选收藏上限 ${max} 只`, favorites_max: max }, 422);
  const unknown = codes.filter((code) => !INDEX_CODES.includes(code));
  if (unknown.length) return json({ ok: false, error: "unknown_index", message: `未收录的指数代码：${unknown.join(", ")}` }, 422);
  const now = new Date().toISOString();
  const statements = [env.DB.prepare("DELETE FROM favorites WHERE user_id = ?1").bind(user.user_id)];
  for (const code of codes) statements.push(env.DB.prepare("INSERT INTO favorites (user_id, code, added_at) VALUES (?1, ?2, ?3)").bind(user.user_id, code, now));
  await env.DB.batch(statements);
  return json({ ok: true, codes, favorites: codes.map((code) => ({ code, added_at: now })) });
}

async function handleContact(request, env) {
  if (!allowRate(`contact:${clientIp(request)}`, 10, 60 * 60 * 1000)) {
    return json({ ok: false, error: "rate_limited", message: "发送太频繁，请稍后再试" }, 429);
  }
  const body = await readJson(request);
  if (!body || typeof body !== "object") return json({ ok: false, error: "invalid", message: "请求格式有误" }, 400);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 200) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ ok: false, error: "invalid", message: "邮箱格式有误" }, 400);
  if (message.length < 5 || message.length > 5000) return json({ ok: false, error: "invalid", message: "留言长度需在 5 到 5000 字之间" }, 400);
  // Same address again within 10 minutes is refused (duplicate guard).
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recent = await env.DB
    .prepare("SELECT id FROM shipsite_contact_messages WHERE json_extract(payload, '$.email') = ?1 AND created_at > ?2 LIMIT 1")
    .bind(email, cutoff)
    .first();
  if (recent) return json({ ok: false, error: "duplicate", message: "这条留言刚刚已经收到，无需重复发送" }, 429);
  const id = `msg_${hexId(8)}`;
  let path = null;
  try {
    const referer = request.headers.get("referer");
    path = referer ? new URL(referer).pathname : null;
  } catch { path = null; }
  await env.DB
    .prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(id, path, JSON.stringify({ email, subject, message }), new Date().toISOString())
    .run();
  return json({ ok: true, id });
}

async function handleEvents(request, env) {
  if (!allowRate(`events:${clientIp(request)}`, 300, 60 * 1000)) return new Response(null, { status: 429 });
  const body = await readJson(request, 4000);
  if (!body || typeof body !== "object") return new Response(null, { status: 204 });
  const name = typeof body.name === "string" ? body.name.slice(0, 80) : null;
  const path = typeof body.path === "string" ? body.path.slice(0, 200) : null;
  const payload = JSON.stringify(body.props ?? {}).slice(0, 2000);
  await env.DB
    .prepare("INSERT INTO site_events (created_at, path, name, payload) VALUES (?1, ?2, ?3, ?4)")
    .bind(new Date().toISOString(), path, name, payload)
    .run();
  return new Response(null, { status: 204 });
}

async function handleLogout(request, env) {
  const sid = parseCookies(request)[SESSION_COOKIE];
  if (sid && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE session_id = ?1").bind(sid).run();
  const clearCookie = sessionCookie("", 0);
  if (!isBrowserNavigation(request)) return json({ ok: true }, 200, { "set-cookie": clearCookie });
  return seal(new Response(null, { status: 302, headers: { location: new URL("/", request.url).toString() } }), env, { "set-cookie": clearCookie });
}

function authorizeUrl(origin, clientId, state) {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", new URL("/api/auth/google/callback", origin).toString());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");
  return url.toString();
}

async function handleGoogleStart(request, env) {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return htmlPage(
      "登录尚未开通",
      [
        "Google 登录还没有接入。本站的估值查询全部免登录可用；收藏会保存在你当前使用的这台设备上，不受影响。",
        "等登录功能开通后，这里会直接跳转到 Google 登录页。",
      ],
      200,
      [
        ["返回估值总表", "/"],
        ["查看会员价格", "/pricing/"],
      ]
    );
  }
  const state = hexId(16);
  const target = authorizeUrl(new URL(request.url).origin, clientId, state);
  return seal(new Response(null, { status: 302, headers: { location: target } }), env, {
    "set-cookie": `${OAUTH_STATE_COOKIE}=${state}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  });
}

function decodeJwtPayload(token) {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

async function handleGoogleCallback(request, env) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieState = parseCookies(request)[OAUTH_STATE_COOKIE];
  const fail = (reason) =>
    htmlPage("登录失败", [`原因：${reason}。请回到首页重试；估值查询不受影响，无需登录即可使用。`], 401, [["返回首页", "/"]]);
  if (!code) return fail("缺少授权码");
  if (!state || !cookieState || state !== cookieState) return fail("状态校验未通过");
  let tokenResponse;
  try {
    tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: new URL("/api/auth/google/callback", url.origin).toString(),
        grant_type: "authorization_code",
      }),
    });
  } catch {
    return fail("无法连接 Google 服务");
  }
  if (!tokenResponse.ok) return fail(`Google 返回 ${tokenResponse.status}`);
  const tokens = await tokenResponse.json();
  const claims = decodeJwtPayload(tokens.id_token ?? "");
  if (!claims?.sub || !claims.email) return fail("未能读取账号信息");
  const userId = `u_${hexId(12)}`;
  const now = new Date().toISOString();
  await env.DB
    .prepare(
      `INSERT INTO users (user_id, google_sub, email, tier, billing_period, created_at)
       VALUES (?1, ?2, ?3, 'free', 'none', ?4)
       ON CONFLICT(google_sub) DO UPDATE SET email = excluded.email`
    )
    .bind(userId, claims.sub, claims.email, now)
    .run();
  const user = await env.DB.prepare("SELECT user_id FROM users WHERE google_sub = ?1").bind(claims.sub).first();
  const sessionId = hexId(24);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await env.DB
    .prepare("INSERT INTO sessions (session_id, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(sessionId, user.user_id, now, expiresAt)
    .run();
  return seal(new Response(null, { status: 302, headers: { location: new URL("/", url.origin).toString() } }), env, {
    "set-cookie": `${sessionCookie(sessionId, Math.floor(SESSION_TTL_MS / 1000))}, ${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
  });
}

async function handleEntitlements(request, env) {
  const user = await sessionUser(env, request);
  if (!user) return json({ ok: false, error: "auth_required" }, 401);
  const entitlement = {
    ...limitsFor(user.tier === "pro" ? "pro" : "free"),
    billing_period: user.billing_period,
    subscription_status: user.tier === "pro" ? "active" : "none",
  };
  return json({ ok: true, ...entitlement });
}

// Payments are deliberately not connected in this release (owner decision:
// pricing is shown in full, checkout stays a placeholder until the payment
// channel and the operating ICP are in place). Browsers get a plain page;
// JSON clients get the contract's 503.
function paymentsNotConnected(request, env) {
  if (isBrowserNavigation(request)) {
    return htmlPage(
      "支付通道接入中",
      ["会员购买还没有开通支付通道，现在不会收取任何费用。免费版的全部估值查询不受影响。", "如需了解开通进展，欢迎通过联系页询问。"],
      503,
      [
        ["查看会员价格", "/pricing/"],
        ["联系站长", "/contact/"],
      ]
    );
  }
  return json({ ok: false, error: "payments_not_connected", message: "支付通道尚未接入，暂无法办理付款" }, 503);
}

// ---------------------------------------------------------------------------
// Paid entitlements the pricing page sells (pricing contract monetization/1.2,
// done-criteria D09/D11/D12). Payments are not connected, so every route here
// is honest about the visitor's plan and never charges anyone: a signed-out
// or free account is intercepted with plan_upgrade_required, and the email
// channel state is reported as it is (no email-provider key on this Worker,
// so nothing sends and nothing pretends to).
import { weeklyReportStatus } from "./weekly.mjs";

const INDEX_ALERT_CODES = ["000300", "000905", "000016", "399001", "399006", "000688", "000906", "000852", "HSI", "HSTECH"];
const EMAIL_CHANNEL_NOTE = "邮件通道未接入（站长尚未配置邮件服务密钥）：提醒已保存待发送，周报同样待发";

async function handleAlertsPost(request, env) {
  if (!env.DB) return json({ ok: false, error: "storage_unavailable", message: "存储暂不可用，请稍后再试" }, 503);
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, error: "invalid_body", message: "请求格式有误" }, 400);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  const metric = body.metric === "pb" ? "pb" : "pe";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return json({ ok: false, error: "invalid_email", message: "请先填写正确的邮箱地址" }, 422);
  }
  if (!INDEX_ALERT_CODES.includes(code)) {
    return json({ ok: false, error: "unknown_index", message: "暂不支持这只指数的分位提醒" }, 422);
  }
  const user = await sessionUser(env, request);
  const tier = user?.tier === "pro" ? "pro" : "free";
  if (tier !== "pro") {
    // mon-accept-2: a free account's alert attempt sees the upgrade
    // interception, never a silent drop and never a purchase flow.
    return json(
      {
        ok: false,
        error: "plan_upgrade_required",
        upgrade: "pro",
        upgrade_url: "/pricing/",
        message: "分位提醒是专业版权益：自选指数突破你设定的分位时邮件通知，每账户可设 10 条。免费版可继续查询全部估值数据。",
      },
      402
    );
  }
  const limit = limitsFor("pro").alerts_per_account ?? 10;
  const active = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM alerts WHERE user_id = ?1 AND status = 'active'")
    .bind(user.user_id)
    .first();
  if ((active?.n ?? 0) >= limit) {
    return json({ ok: false, error: "alert_limit_reached", message: `每账户最多 ${limit} 条提醒，可先删除不再需要的提醒` }, 422);
  }
  const duplicate = await env.DB
    .prepare("SELECT id FROM alerts WHERE user_id = ?1 AND code = ?2 AND metric = ?3 AND status = 'active' LIMIT 1")
    .bind(user.user_id, code, metric)
    .first();
  if (duplicate) return json({ ok: false, error: "duplicate_alert", message: "这只指数的同维度提醒已存在，无需重复设置" }, 409);
  const id = `al_${hexId(8)}`;
  await env.DB
    .prepare("INSERT INTO alerts (id, user_id, code, metric, email, status, created_at) VALUES (?1, ?2, ?3, ?4, ?5, 'active', ?6)")
    .bind(id, user.user_id, code, metric, email, new Date().toISOString())
    .run();
  return json({
    ok: true,
    alert: { id, code, metric },
    email_channel: "not_connected",
    email_channel_note: EMAIL_CHANNEL_NOTE,
    message: "提醒已保存。邮件通道接入后开始发送，无需重复设置。",
  });
}

async function handleAlertsGet(request, env) {
  if (!env.DB) return json({ ok: false, error: "storage_unavailable" }, 503);
  const user = await sessionUser(env, request);
  if (!user) return json({ ok: false, error: "auth_required", message: "登录后可查看已设的分位提醒" }, 401);
  const result = await env.DB
    .prepare("SELECT id, code, metric, status, created_at FROM alerts WHERE user_id = ?1 ORDER BY created_at DESC")
    .bind(user.user_id)
    .all();
  const tier = user.tier === "pro" ? "pro" : "free";
  return json({
    ok: true,
    alerts: result.results ?? [],
    alerts_per_account: limitsFor(tier).alerts_per_account ?? 0,
    email_channel: "not_connected",
    email_channel_note: EMAIL_CHANNEL_NOTE,
  });
}

async function handleAlertsDelete(request, env) {
  if (!env.DB) return json({ ok: false, error: "storage_unavailable" }, 503);
  const user = await sessionUser(env, request);
  if (!user) return json({ ok: false, error: "auth_required" }, 401);
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) return json({ ok: false, error: "invalid", message: "缺少提醒 id" }, 400);
  const result = await env.DB.prepare("DELETE FROM alerts WHERE id = ?1 AND user_id = ?2").bind(id, user.user_id).run();
  if (!result.meta.changes) return json({ ok: false, error: "not_found", message: "没有找到这条提醒" }, 404);
  return json({ ok: true });
}

function csvCell(value) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// GET /api/export — the full valuation_snapshots history as CSV. Done-criteria
// D11: pro plan gated (30 downloads a month), unauthenticated visitors are
// refused by the server; a browser gets a plain-language page, a JSON client
// the structured refusal.
async function handleExportGet(request, env) {
  if (!env.DB) return json({ ok: false, error: "storage_unavailable", message: "存储暂不可用，请稍后再试" }, 503);
  const user = await sessionUser(env, request);
  if (!user) {
    if (isBrowserNavigation(request)) {
      return htmlPage(
        "导出是专业版权益",
        [
          "全历史数据导出 CSV（每月 30 次）面向登录的专业版账户。免费版可继续查询全部估值数据，无需登录。",
          "登录与支付通道正在接入；接入后这里会直接开始下载。",
        ],
        401,
        [
          ["查看会员价格", "/pricing/"],
          ["返回估值总表", "/"],
        ]
      );
    }
    return json({ ok: false, error: "auth_required", upgrade: "pro", upgrade_url: "/pricing/", message: "数据导出是专业版权益（每月 30 次），需要登录的专业版账户。" }, 401);
  }
  const tier = user.tier === "pro" ? "pro" : "free";
  if (tier !== "pro") {
    if (isBrowserNavigation(request)) {
      return htmlPage(
        "导出是专业版权益",
        [
          "你当前是免费版：全历史数据导出 CSV（每月 30 次）包含在专业版里。免费版可继续查询全部估值数据。",
          "支付通道正在接入；接入后即可开通专业版并直接导出。",
        ],
        402,
        [
          ["查看会员价格", "/pricing/"],
          ["返回估值总表", "/"],
        ]
      );
    }
    return json({ ok: false, error: "plan_upgrade_required", upgrade: "pro", upgrade_url: "/pricing/", message: "数据导出是专业版权益（每月 30 次）。免费版可继续查询全部估值数据。" }, 402);
  }
  const limit = limitsFor("pro").export_downloads_per_month ?? 30;
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const used = await env.DB
    .prepare("SELECT COUNT(*) AS n FROM export_log WHERE user_id = ?1 AND created_at >= ?2")
    .bind(user.user_id, monthStart.toISOString())
    .first();
  if ((used?.n ?? 0) >= limit) {
    return json({ ok: false, error: "export_quota_exhausted", message: `本月 ${limit} 次导出已用完，下月 1 日重置` }, 429);
  }
  const result = await env.DB
    .prepare("SELECT data_date, code, name, pe_ttm, pb, ps, percentiles, temp, methodology FROM valuation_snapshots ORDER BY data_date ASC, code ASC")
    .all();
  const rows = result.results ?? [];
  if (!rows.length) return json({ ok: false, error: "no_data", message: "暂无可导出的快照数据" }, 503);
  const header = ["数据日", "代码", "名称", "市盈率PE(TTM)", "市净率PB", "市销率PS", "PE分位近10年(%)", "PB分位近10年(%)", "温度", "口径与来源"];
  const lines = [header.map(csvCell).join(",")];
  for (const row of rows) {
    let pcts = {};
    try {
      pcts = row.percentiles ? JSON.parse(row.percentiles) : {};
    } catch {
      pcts = {};
    }
    lines.push(
      [row.data_date, row.code, row.name, row.pe_ttm, row.pb, row.ps, pcts.pe_pct_10y ?? "", pcts.pb_pct_10y ?? "", row.temp, row.methodology]
        .map(csvCell)
        .join(",")
    );
  }
  const latest = rows[rows.length - 1]?.data_date ?? "latest";
  await env.DB
    .prepare("INSERT INTO export_log (id, user_id, created_at) VALUES (?1, ?2, ?3)")
    .bind(`ex_${hexId(8)}`, user.user_id, new Date().toISOString())
    .run();
  return new Response(`\uFEFF${lines.join("\n")}\n`, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="valuation-history-${latest}.csv"`,
      "cache-control": "no-store",
    },
  });
}

// GET /api/reports/weekly — the weekly report's honest state (D12): built
// weekly from the verified snapshots, recorded 待发 while the email channel
// is not connected. A browser gets a plain-language status page.
async function handleWeeklyReportStatus(request, env) {
  const status = await weeklyReportStatus(env);
  const job = status.job;
  if (isBrowserNavigation(request)) {
    return htmlPage(
      "每周估值周报",
      [
        "专业版订阅包含每周估值周报邮件：站长每周核验发布后，按最近一期核验快照生成一周估值概览（各指数 PE/PB 与分位、温度）发送到订阅邮箱。",
        job
          ? `最近一期周报（${job.week_of}，数据日 ${job.report_date ?? "—"}）：已生成待发。${job.note ?? ""}`
          : "周报任务尚未运行：站长每周核验发布后自动生成一期。",
        "邮件通道尚未接入（站长还未配置邮件服务密钥），所以周报与分位提醒暂时都处于待发状态；通道接入后自动开始发送，订阅者无需重复操作。",
        "免费版不发送周报，但可继续查询全部估值数据。",
      ],
      200,
      [
        ["查看会员价格", "/pricing/"],
        ["返回估值总表", "/"],
      ]
    );
  }
  return json({ ok: true, email_channel: "not_connected", email_channel_note: EMAIL_CHANNEL_NOTE, ...status });
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname}`;
  const send = (response, extra) => seal(response, env, extra);

  try {
    if (route === "POST /api/_site/contact") return send(await handleContact(request, env));
    if (route === "POST /api/_site/events") return send(await handleEvents(request, env));
    if (route === "GET /api/auth/me") return send(await handleMe(request, env));
    if (route === "GET /api/auth/google/start") return send(await handleGoogleStart(request, env));
    if (route === "GET /api/auth/google/callback") return send(await handleGoogleCallback(request, env));
    if (route === "POST /api/auth/logout" || route === "GET /api/auth/logout") return send(await handleLogout(request, env));
    if (route === "GET /api/favorites") return send(await handleFavoritesGet(request, env));
    if (route === "PUT /api/favorites") return send(await handleFavoritesPut(request, env));
    if (route === "GET /api/entitlements") return send(await handleEntitlements(request, env));
    if (route === "GET /api/pay/plan") return send(json({ ok: true, currency: "CNY", payments_connected: false, plans: PLANS }));
    if (url.pathname === "/api/pay/checkout" || url.pathname === "/api/pay/return" || url.pathname === "/api/pay/portal") {
      if (request.method !== "GET" && request.method !== "POST") return send(json({ ok: false, error: "method_not_allowed" }, 405));
      return send(paymentsNotConnected(request, env));
    }
    if (route === "POST /api/pay/webhook") return send(json({ ok: false, error: "payments_not_connected", message: "支付通道尚未接入" }, 503));
    if (route === "POST /api/alerts") return send(await handleAlertsPost(request, env));
    if (route === "GET /api/alerts") return send(await handleAlertsGet(request, env));
    if (route === "DELETE /api/alerts") return send(await handleAlertsDelete(request, env));
    if (route === "GET /api/export") return send(await handleExportGet(request, env));
    if (route === "GET /api/reports/weekly") return send(await handleWeeklyReportStatus(request, env));
    return send(json({ ok: false, error: "not_found" }, 404));
  } catch (error) {
    console.error(`api-error ${route}: ${error?.message ?? error}`);
    if (url.pathname.startsWith("/api/_site/events")) return new Response(null, { status: 204 });
    return send(json({ ok: false, error: "server_error" }, 500));
  }
}

export { handleApi };
