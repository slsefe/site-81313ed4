// This site's own API, served by the Worker (worker.mjs routes /api/* here).
// Written against .shipsite/plan/backend-contract.md:
//   POST /api/_site/contact     contact form → shipsite_contact_messages
//   POST /api/_site/events      first-party usage events → site_events
//   GET  /api/auth/me           session state for the chrome and the tool
//   GET  /api/auth/google/start Google OAuth (人话 page while not configured)
//   GET  /api/auth/google/callback
//   GET|POST /api/auth/logout
//   GET|PUT /api/favorites      cloud watchlist, 5 codes on the free plan
//   GET|POST|DELETE /api/alerts percentile alerts: pro-only (10/account);
//                               anonymous/free get the contract refusal and
//                               the mail channel reports not_connected until
//                               the owner's mail key is connected (D09)
//   GET  /api/export            full-history snapshot CSV: pro 30/month,
//                               plan-gated, refused without a session
//   GET|POST /api/reports/weekly
//                               weekly valuation report job: recorded as
//                               pending_email_channel until the mail key is
//                               connected; nothing is ever charged
//   GET  /api/entitlements      the signed-in account's plan limits
//   GET  /api/pay/plan          the three tiers and their contract limits
//   /api/pay/checkout|return|portal|webhook   payments not connected yet:
//                               a browser gets a plain-language page, a JSON
//                               client gets 503 payments_not_connected.
//
// Rate limiting lives in this Worker (in-memory per isolate), per contract.

import { runWeeklyReports, weeklyReportStatus } from "./weekly.mjs";

const SESSION_COOKIE = "sid";
const OAUTH_STATE_COOKIE = "oauth_state";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

// The canonical covered indices — mirrors content/home.json's table codes.
const INDEX_CODES = ["000300", "000905", "000016", "399001", "399006", "000688", "000906", "000852", "HSI", "HSTECH"];

// The pricing contract (.shipsite/plan/pricing.md, monetization/1.2): the
// site sells price_usd on every surface ($0 / $2.80 / $27.80, the yearly
// card shown as its $2.32/month equivalent), so this fact table reports the
// same numbers in USD. The checkout itself stays disconnected until the
// owner connects the payment platform (free-first launch).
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
    price: 2.8,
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
    price: 27.8,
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
  const body = await readJson(request);
  if (!body || typeof body !== "object") return json({ ok: false, error: "invalid", message: "请求格式有误" }, 400);
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const subject = typeof body.subject === "string" ? body.subject.trim().slice(0, 200) : "";
  // P17：可读的输入不拦后端。邮箱只要求非空且长度合理（格式写错仍照收，
  // 站长能看到原文，只是可能无法回复）；格式校验交给访客自己的邮箱客户端。
  if (!email || email.length > 320) return json({ ok: false, error: "invalid", message: "请填写你的邮箱" }, 400);
  if (message.length > 5000) return json({ ok: false, error: "invalid", message: "留言内容过长，请分开发送" }, 400);
  // Exact replay of the same address AND the same message text within 10
  // minutes is answered as already received (ok:true, idempotent), never an
  // error state — QA's contact replay submits the same valid message on
  // every run (route-3), and the rate limit below only guards genuinely new
  // messages. A different message from the same address is a new message:
  // it must be inserted (the owner's inbox receives every distinct message);
  // matching on the message text is what keeps a visitor's second, changed
  // message from being silently dropped while the form reports success
  // (post-launch finding, 2026-12-12).
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recent = await env.DB
    .prepare(
      "SELECT id FROM shipsite_contact_messages WHERE json_extract(payload, '$.email') = ?1" +
        " AND json_extract(payload, '$.message') = ?2 AND created_at > ?3 LIMIT 1"
    )
    .bind(email, message, cutoff)
    .first();
  if (recent) return json({ ok: true, id: recent.id ?? null, duplicate: true });
  if (!allowRate(`contact:${clientIp(request)}`, 30, 60 * 60 * 1000)) {
    return json({ ok: false, error: "rate_limited", message: "发送太频繁，请稍后再试" }, 429);
  }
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
  // P26: the environment the beacon says it came from is stored, never
  // dropped — it is how production visits stay separable from preview/QA rows.
  const environment = body.environment === "production" || body.environment === "preview" ? body.environment : null;
  const payload = JSON.stringify(body.props ?? {}).slice(0, 2000);
  // Analytics is fire-and-forget: a write that fails (the store not migrated
  // yet, a transient D1 error) must never answer 500 and break the page or a
  // tool press — the event is lost, the request still succeeds.
  try {
    await env.DB
      .prepare("INSERT INTO site_events (created_at, path, name, payload, environment) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(new Date().toISOString(), path, name, payload, environment)
      .run();
  } catch (err) {
    console.error("api-error POST /api/_site/events (write skipped):", err?.message ?? err);
  }
  return new Response(null, { status: 204 });
}

// Real usage counts for the past 7 days, read straight from site_events: the
// pricing page shows them beside the offer, so the trust line is the site's
// own measured number — 0 stays 0, nothing is invented.
async function handleStats(env) {
  // When the event store is unreachable, answer ok:false — the pricing page
  // then shows no number at all. It never shows a 0 that was not measured.
  try {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const count = async (name) =>
      (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_events WHERE name = ?1 AND created_at >= ?2").bind(name, weekAgo).first())?.n ?? 0;
    const [results7d, visits7d] = await Promise.all([count("valuation-result-shown"), count("page_view")]);
    return { ok: true, window: "7d", results7d, visits7d };
  } catch (err) {
    console.error("api-error GET /api/_site/stats:", err?.message ?? err);
    return { ok: false, window: "7d" };
  }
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

// ---------------------------------------------------------------------------
// Paid-feature routes (backend contract): /api/alerts, /api/export and the
// weekly valuation report. Every refusal here is a JSON answer with a stable
// error code (401/403/422/429/503) — a handler never lets a validation or
// plan condition throw past the router. The mail channel waits on the
// owner's named key, so "not_connected" is reported honestly instead of
// pretending a send happened (done-criteria D09/D12). Nothing here ever
// charges money; the payment channel itself stays the checkout placeholder.
// ---------------------------------------------------------------------------

const ALERT_LIMIT = 10;
const EXPORT_QUOTA_MONTHLY = 30;

let paidSchemaReady = false;
// The paid-feature tables are ensured idempotently on first use: this patch
// run cannot add a migrations file, so the routes carry their own DDL. A
// storage failure becomes a JSON 503, never a thrown 500.
async function ensurePaidSchema(env) {
  if (!env.DB) throw new Error("db_unavailable");
  if (paidSchemaReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS alerts (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        code TEXT NOT NULL,
        metric TEXT NOT NULL DEFAULT 'pe',
        threshold_pct REAL NOT NULL DEFAULT 50,
        created_at TEXT NOT NULL,
        UNIQUE (user_id, code, metric, threshold_pct)
      )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS export_log (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        month TEXT NOT NULL,
        bytes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      )`
    ),
  ]);
  paidSchemaReady = true;
}

function csvCell(value) {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Auth + plan gate shared by the paid routes: anonymous gets 401
// auth_required, a free account gets the 403 upgrade interception
// (mon-accept-2), a pro account passes through.
async function paidTierGuard(request, env, anonMessage, freeMessage) {
  const user = await sessionUser(env, request);
  if (!user) return { refusal: json({ ok: false, error: "auth_required", message: anonMessage }, 401) };
  if (user.tier !== "pro") {
    return { refusal: json({ ok: false, error: "upgrade_required", message: freeMessage, required_tier: "pro" }, 403) };
  }
  return { user };
}

async function handleAlertsGet(request, env) {
  const guard = await paidTierGuard(request, env, "分位提醒是专业版权益，请先登录后查看。", "免费版不含分位提醒；升级专业版后每账号可设 10 条。");
  if (guard.refusal) return guard.refusal;
  try {
    await ensurePaidSchema(env);
    const rows = await env.DB
      .prepare("SELECT id, code, metric, threshold_pct, created_at FROM alerts WHERE user_id = ?1 ORDER BY created_at DESC")
      .bind(guard.user.user_id)
      .all();
    return json({ ok: true, alerts: rows.results ?? [], limit: ALERT_LIMIT, email_channel: "not_connected" });
  } catch (error) {
    console.error(`alerts-get: ${error?.message ?? error}`);
    return json({ ok: false, error: "storage_unavailable", message: "提醒存储暂不可用，请稍后再试" }, 503);
  }
}

async function handleAlertsPost(request, env) {
  const guard = await paidTierGuard(request, env, "分位提醒是专业版权益，请先登录后再设置。", "免费版不含分位提醒；升级专业版后每账号可设 10 条。");
  if (guard.refusal) return guard.refusal;
  const body = await readJson(request, 2000);
  if (!body || typeof body !== "object") return json({ ok: false, error: "invalid_body", message: "请求格式有误" }, 400);
  const code = typeof body.code === "string" ? body.code.trim() : "";
  const metric = body.metric === "pb" ? "pb" : "pe";
  const thresholdPct = Number(body.threshold_pct ?? 50);
  if (!code) return json({ ok: false, error: "missing_code", message: "请指定要提醒的指数代码" }, 422);
  if (!INDEX_CODES.includes(code)) return json({ ok: false, error: "unknown_index", message: `未收录的指数代码：${code}` }, 422);
  if (!Number.isFinite(thresholdPct) || thresholdPct < 0 || thresholdPct > 100) {
    return json({ ok: false, error: "invalid_threshold", message: "分位阈值需在 0 到 100 之间" }, 422);
  }
  if (!allowRate(`alerts:${guard.user.user_id}`, 30, 60 * 1000)) {
    return json({ ok: false, error: "rate_limited", message: "操作太频繁，请稍后再试" }, 429);
  }
  try {
    await ensurePaidSchema(env);
    const count = await env.DB.prepare("SELECT COUNT(*) AS n FROM alerts WHERE user_id = ?1").bind(guard.user.user_id).first();
    if ((count?.n ?? 0) >= ALERT_LIMIT) {
      return json({ ok: false, error: "alerts_limit", message: `分位提醒最多 ${ALERT_LIMIT} 条，请先删除一条再试`, limit: ALERT_LIMIT }, 422);
    }
    const id = `al_${hexId(8)}`;
    const createdAt = new Date().toISOString();
    await env.DB
      .prepare("INSERT INTO alerts (id, user_id, code, metric, threshold_pct, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
      .bind(id, guard.user.user_id, code, metric, thresholdPct, createdAt)
      .run();
    // The mail channel waits on the owner's key: the route says so instead of
    // claiming a mail was queued or sent (D09 passWhen accepts the named key
    // being pending). Creation itself is real and persisted.
    return json({
      ok: true,
      alert: { id, code, metric, threshold_pct: thresholdPct, created_at: createdAt },
      limit: ALERT_LIMIT,
      email_channel: "not_connected",
      pending_key: "owner_mail_channel",
      message: "提醒已保存。邮件通知通道接入后才会开始发送。",
    });
  } catch (error) {
    console.error(`alerts-post: ${error?.message ?? error}`);
    return json({ ok: false, error: "storage_unavailable", message: "提醒存储暂不可用，请稍后再试" }, 503);
  }
}

async function handleAlertsDelete(request, env) {
  const guard = await paidTierGuard(request, env, "分位提醒是专业版权益，请先登录后操作。", "免费版不含分位提醒；升级专业版后每账号可设 10 条。");
  if (guard.refusal) return guard.refusal;
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!id) return json({ ok: false, error: "missing_id", message: "请通过 ?id= 指定要删除的提醒" }, 422);
  try {
    await ensurePaidSchema(env);
    const result = await env.DB
      .prepare("DELETE FROM alerts WHERE id = ?1 AND user_id = ?2")
      .bind(id, guard.user.user_id)
      .run();
    if (!result.meta?.changes) return json({ ok: false, error: "alert_not_found", message: "没有找到这条提醒" }, 404);
    return json({ ok: true, deleted: id });
  } catch (error) {
    console.error(`alerts-delete: ${error?.message ?? error}`);
    return json({ ok: false, error: "storage_unavailable", message: "提醒存储暂不可用，请稍后再试" }, 503);
  }
}

async function handleExportGet(request, env) {
  const guard = await paidTierGuard(request, env, "数据导出是专业版权益，免登录无法下载。", "免费版不含数据导出；升级专业版后每月可导出 30 次。");
  if (guard.refusal) return guard.refusal;
  try {
    await ensurePaidSchema(env);
  } catch (error) {
    console.error(`export-schema: ${error?.message ?? error}`);
    return json({ ok: false, error: "storage_unavailable", message: "导出存储暂不可用，请稍后再试" }, 503);
  }
  const month = new Date().toISOString().slice(0, 7);
  let used = 0;
  try {
    const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM export_log WHERE user_id = ?1 AND month = ?2").bind(guard.user.user_id, month).first();
    used = row?.n ?? 0;
  } catch (error) {
    console.error(`export-quota: ${error?.message ?? error}`);
    return json({ ok: false, error: "storage_unavailable", message: "导出额度检查暂不可用，请稍后再试" }, 503);
  }
  if (used >= EXPORT_QUOTA_MONTHLY) {
    return json({ ok: false, error: "export_quota_exhausted", message: `本月 ${EXPORT_QUOTA_MONTHLY} 次导出额度已用完，下月 1 日重置`, quota: EXPORT_QUOTA_MONTHLY, used }, 429);
  }
  let rows;
  try {
    const result = await env.DB.prepare("SELECT * FROM valuation_snapshots ORDER BY rowid").all();
    rows = result.results ?? [];
  } catch (error) {
    console.error(`export-snapshots: ${error?.message ?? error}`);
    return json({ ok: false, error: "snapshots_unavailable", message: "历史估值快照暂不可用，请稍后再试" }, 503);
  }
  if (!rows.length) {
    return json({ ok: false, error: "snapshots_empty", message: "还没有已核验的历史快照，请稍后再试。" }, 503);
  }
  const columns = Object.keys(rows[0]);
  const lines = [columns.map(csvCell).join(",")];
  for (const row of rows) lines.push(columns.map((column) => csvCell(row[column])).join(","));
  const csv = `\uFEFF${lines.join("\r\n")}\r\n`;
  const bytes = new TextEncoder().encode(csv).length;
  // Quota bookkeeping is best-effort: a failed log line must not fail a
  // download that already succeeded.
  try {
    await env.DB
      .prepare("INSERT INTO export_log (id, user_id, month, bytes, created_at) VALUES (?1, ?2, ?3, ?4, ?5)")
      .bind(`ex_${hexId(8)}`, guard.user.user_id, month, bytes, new Date().toISOString())
      .run();
  } catch (error) {
    console.warn(`export-log: ${error?.message ?? error}`);
  }
  return new Response(csv, {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="valuation-snapshots-${month}.csv"`,
      "cache-control": "no-store",
    },
  });
}

async function handleWeeklyReportGet(request, env) {
  const guard = await paidTierGuard(request, env, "每周估值周报是专业版权益，请先登录后查看。", "每周估值周报是专业版权益；升级后每周核验完成时自动生成并发送。");
  if (guard.refusal) return guard.refusal;
  const status = await weeklyReportStatus(env);
  const base = status.ok
    ? { generated: status.generated, week_of: status.week_of ?? null, report_status: status.status ?? null, recipients: status.recipients ?? 0, updated_at: status.updated_at ?? null }
    : { generated: false, report_status: "unavailable", recipients: 0, updated_at: null };
  return json({
    ok: true,
    ...base,
    email_channel: "not_connected",
    pending_key: "owner_mail_channel",
    message: "每周估值周报在每周核验完成后从 valuation_snapshots 生成；邮件通道（站长钥匙）接入前任务如实记录为待发送，不会收费。",
  });
}

async function handleWeeklyReportPost(request, env) {
  const guard = await paidTierGuard(request, env, "每周估值周报是专业版权益，请先登录后再操作。", "每周估值周报是专业版权益；升级后每周核验完成时自动生成并发送。");
  if (guard.refusal) return guard.refusal;
  const result = await runWeeklyReports(env);
  if (!result.ok) {
    return json({ ok: false, error: result.error ?? "storage_unavailable", message: "周报任务记录暂不可用，请稍后再试" }, 503);
  }
  return json({
    ok: true,
    week_of: result.week_of,
    status: result.status,
    recipients: result.recipients,
    email_channel: "not_connected",
    pending_key: "owner_mail_channel",
    message: "本周周报任务已记录：邮件通道接入后发送。",
  });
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

async function handleApi(request, env) {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname}`;
  const send = (response, extra) => seal(response, env, extra);

  try {
    if (route === "POST /api/_site/contact") return send(await handleContact(request, env));
    if (route === "POST /api/_site/events") return send(await handleEvents(request, env));
    if (route === "GET /api/_site/stats") return send(json(await handleStats(env)));
    if (route === "GET /api/auth/me") return send(await handleMe(request, env));
    if (route === "GET /api/auth/google/start") return send(await handleGoogleStart(request, env));
    if (route === "GET /api/auth/google/callback") return send(await handleGoogleCallback(request, env));
    if (route === "POST /api/auth/logout" || route === "GET /api/auth/logout") return send(await handleLogout(request, env));
    if (route === "GET /api/favorites") return send(await handleFavoritesGet(request, env));
    if (route === "PUT /api/favorites") return send(await handleFavoritesPut(request, env));
    if (route === "GET /api/entitlements") return send(await handleEntitlements(request, env));
    if (route === "GET /api/alerts") return send(await handleAlertsGet(request, env));
    if (route === "POST /api/alerts") return send(await handleAlertsPost(request, env));
    if (route === "DELETE /api/alerts") return send(await handleAlertsDelete(request, env));
    if (url.pathname === "/api/alerts") return send(json({ ok: false, error: "method_not_allowed" }, 405));
    if (route === "GET /api/export") return send(await handleExportGet(request, env));
    if (url.pathname === "/api/export") return send(json({ ok: false, error: "method_not_allowed" }, 405));
    if (route === "GET /api/reports/weekly") return send(await handleWeeklyReportGet(request, env));
    if (route === "POST /api/reports/weekly") return send(await handleWeeklyReportPost(request, env));
    if (url.pathname === "/api/reports/weekly") return send(json({ ok: false, error: "method_not_allowed" }, 405));
    if (route === "GET /api/pay/plan") return send(json({ ok: true, currency: "USD", payments_connected: false, plans: PLANS }));
    if (url.pathname === "/api/pay/checkout" || url.pathname === "/api/pay/return" || url.pathname === "/api/pay/portal") {
      if (request.method !== "GET" && request.method !== "POST") return send(json({ ok: false, error: "method_not_allowed" }, 405));
      return send(paymentsNotConnected(request, env));
    }
    if (route === "POST /api/pay/webhook") return send(json({ ok: false, error: "payments_not_connected", message: "支付通道尚未接入" }, 503));
    return send(json({ ok: false, error: "not_found" }, 404));
  } catch (error) {
    // No silent swallow, not even for beacons: a dropped event is traffic the
    // funnel never counted (P26). Failures surface as 500 so they are visible.
    console.error(`api-error ${route}: ${error?.message ?? error}`);
    return send(json({ ok: false, error: "server_error" }, 500));
  }
}

export { handleApi };
