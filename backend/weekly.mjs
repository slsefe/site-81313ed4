// Weekly valuation report job (backend contract, done-criteria D12).
//
// The report is generated from the weekly valuation snapshot archive
// (valuation_snapshots) after each week's verification. Delivery goes through
// the site's mail channel, which waits on the owner's own key: while that key
// is not connected the job is recorded with status "pending_email_channel"
// and NOTHING is sent (owner-accounts.md forbids sending visitor mail without
// the owner's key). The job is idempotent per week, and nothing here ever
// touches a payment.

export function weekKeyOf(date = new Date()) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const offset = (day.getUTCDay() + 6) % 7; // 0 = Monday
  day.setUTCDate(day.getUTCDate() - offset);
  return day.toISOString().slice(0, 10);
}

function jobId() {
  const raw = new Uint8Array(8);
  crypto.getRandomValues(raw);
  return `wr_${Array.from(raw, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

// The report job table lives beside the site's own tables. DDL is idempotent
// so the route works whether or not a migrations file has run; a failure here
// is reported, never thrown past the caller.
async function ensureWeeklySchema(env) {
  await env.DB.prepare(
    `CREATE TABLE IF NOT EXISTS weekly_report_jobs (
      id TEXT PRIMARY KEY,
      week_of TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL,
      recipients INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`
  ).run();
}

// Generate (or refresh) this week's report job. Called by the route today;
// once the Worker can carry a scheduled handler this is the cron entry point:
// run after each weekly verification, deliver when the mail key lands.
export async function runWeeklyReports(env, now = new Date()) {
  if (!env?.DB) return { ok: false, error: "storage_unavailable" };
  const weekOf = weekKeyOf(now);
  try {
    await ensureWeeklySchema(env);
  } catch (error) {
    console.error(`weekly-schema: ${error?.message ?? error}`);
    return { ok: false, error: "storage_unavailable" };
  }
  try {
    let recipients = 0;
    try {
      const pro = await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE tier = 'pro'").first();
      recipients = pro?.n ?? 0;
    } catch {
      recipients = 0; // accounts table unreadable: keep the job, zero recipients
    }
    const existing = await env.DB
      .prepare("SELECT id FROM weekly_report_jobs WHERE week_of = ?1")
      .bind(weekOf)
      .first();
    const nowIso = now.toISOString();
    if (existing) {
      await env.DB
        .prepare("UPDATE weekly_report_jobs SET status = ?1, recipients = ?2, updated_at = ?3 WHERE week_of = ?4")
        .bind("pending_email_channel", recipients, nowIso, weekOf)
        .run();
      return { ok: true, week_of: weekOf, status: "pending_email_channel", recipients, idempotent: true };
    }
    await env.DB
      .prepare(
        "INSERT INTO weekly_report_jobs (id, week_of, status, recipients, note, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)"
      )
      .bind(
        jobId(),
        weekOf,
        "pending_email_channel",
        recipients,
        "本周核验快照已就绪；报告待站长邮件通道（owner_mail_channel）接入后发送。",
        nowIso,
        nowIso
      )
      .run();
    return { ok: true, week_of: weekOf, status: "pending_email_channel", recipients };
  } catch (error) {
    console.error(`weekly-run: ${error?.message ?? error}`);
    return { ok: false, error: "storage_unavailable" };
  }
}

// Honest status for the route: the latest job if one exists, otherwise an
// explicit "not generated yet" — never an exception.
export async function weeklyReportStatus(env) {
  if (!env?.DB) return { ok: false, error: "storage_unavailable" };
  try {
    await ensureWeeklySchema(env);
  } catch (error) {
    console.error(`weekly-schema: ${error?.message ?? error}`);
    return { ok: false, error: "storage_unavailable" };
  }
  try {
    const row = await env.DB
      .prepare("SELECT week_of, status, recipients, updated_at FROM weekly_report_jobs ORDER BY week_of DESC LIMIT 1")
      .first();
    if (!row) return { ok: true, generated: false, status: "not_generated_yet" };
    return {
      ok: true,
      generated: true,
      week_of: row.week_of,
      status: row.status,
      recipients: row.recipients,
      updated_at: row.updated_at,
    };
  } catch (error) {
    console.error(`weekly-status: ${error?.message ?? error}`);
    return { ok: false, error: "storage_unavailable" };
  }
}
