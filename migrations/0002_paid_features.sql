-- 0002_paid_features.sql — tables behind the paid entitlements the pricing
-- page sells (pricing contract monetization/1.2, done-criteria D09/D11/D12).
-- Payments are not connected, so nothing here charges anyone:
--   alerts               percentile alerts on watched indices (pro: 10 active;
--                        free accounts get plan_upgrade_required, mon-accept-2)
--   export_log           one row per CSV download, for the 30/month quota
--   weekly_report_jobs   the weekly report job's honest state (待发 while no
--                        email channel is connected, D12)
-- valuation_snapshots (0001) stays the report's and the CSV's source of truth.

CREATE TABLE alerts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id),
  code TEXT NOT NULL,
  metric TEXT NOT NULL DEFAULT 'pe',
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);
CREATE INDEX idx_alerts_user ON alerts(user_id, status);

CREATE TABLE export_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_export_user_time ON export_log(user_id, created_at);

CREATE TABLE weekly_report_jobs (
  id TEXT PRIMARY KEY,
  week_of TEXT NOT NULL UNIQUE,
  report_date TEXT,
  recipients INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);
