// The weekly valuation report job (done-criteria D12): each week after the
// owner's Saturday verification publish, a job row records that week's
// report, built from valuation_snapshots, for the pro subscribers. This site
// has no email-provider key (owner-accounts.md: without one, build no visitor
// email at all — declare no key, ask for none), so the job never sends and
// never touches the payment platform: it records the honest 待发 state that
// GET /api/reports/weekly answers with. When the owner later connects an
// email channel, this job is where the send hooks in.

function hexShort() {
  const raw = new Uint8Array(4);
  crypto.getRandomValues(raw);
  return Array.from(raw, (b) => b.toString(16).padStart(2, "0")).join("");
}

// Idempotent per week: the cron may fire more than once in a maintenance
// window; only the first run records the week.
export async function runWeeklyReports(env) {
  if (!env.DB) return { ok: false, reason: "no_db" };
  const now = new Date();
  const weekOf = now.toISOString().slice(0, 10);
  const existing = await env.DB
    .prepare("SELECT id, status FROM weekly_report_jobs WHERE week_of = ?1 LIMIT 1")
    .bind(weekOf)
    .first();
  if (existing) return { ok: true, skipped: true, id: existing.id, status: existing.status };

  const latest = await env.DB
    .prepare("SELECT MAX(data_date) AS d, COUNT(*) AS n FROM valuation_snapshots")
    .first();
  let recipients = [];
  try {
    const res = await env.DB
      .prepare("SELECT email FROM users WHERE tier = 'pro' AND email IS NOT NULL")
      .all();
    recipients = (res.results ?? []).map((r) => r.email).filter(Boolean);
  } catch {
    recipients = []; // users table exists from 0001; a missing table just means no subscribers yet
  }

  const id = `wr_${weekOf.replaceAll("-", "")}_${hexShort()}`;
  const note =
    "周报已按最近核验快照生成；邮件通道未接入（无邮件服务密钥），接入后自动发送给专业版订阅者";
  await env.DB
    .prepare(
      "INSERT INTO weekly_report_jobs (id, week_of, report_date, recipients, status, note, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
    )
    .bind(id, weekOf, latest?.d ?? null, recipients.length, "pending_email_channel", note, now.toISOString())
    .run();
  return {
    ok: true,
    id,
    status: "pending_email_channel",
    report_date: latest?.d ?? null,
    recipients: recipients.length,
  };
}

// What GET /api/reports/weekly answers with: the latest job's honest state —
// never a promise of email delivery.
export async function weeklyReportStatus(env) {
  if (!env.DB) return { ok: false, reason: "no_db", job: null, email_channel: "not_connected" };
  try {
    const job = await env.DB
      .prepare(
        "SELECT id, week_of, report_date, recipients, status, note, created_at FROM weekly_report_jobs ORDER BY created_at DESC LIMIT 1"
      )
      .first();
    const latest = await env.DB
      .prepare("SELECT MAX(data_date) AS d, COUNT(*) AS n FROM valuation_snapshots")
      .first();
    return {
      ok: true,
      job: job ?? null,
      email_channel: "not_connected",
      snapshot: { latest_date: latest?.d ?? null, rows: latest?.n ?? 0 },
    };
  } catch {
    // Migrations not applied yet or D1 briefly unavailable: answer the honest
    // pending state instead of throwing a 500 at the visitor.
    return {
      ok: true,
      job: null,
      email_channel: "not_connected",
      reason: "db_pending",
      snapshot: { latest_date: null, rows: 0 },
    };
  }
}
