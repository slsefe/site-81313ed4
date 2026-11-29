-- 0001_init.sql — this site's D1 schema and the first verified snapshot.
--
-- Tables (per .shipsite/plan/backend-contract.md and owner-accounts.md):
--   users / sessions               Google sign-in (server-side sessions)
--   favorites                      cloud-synced watchlist (5 free / 50 pro)
--   subscriptions                  purchased plan state (payments not connected yet)
--   valuation_snapshots            the weekly verified valuation archive the
--                                  owner publishes from (the rendered pages read
--                                  the same values from content/home.json)
--   shipsite_contact_messages      contact form messages (platform contract)
--   site_events                    first-party usage events

CREATE TABLE users (
  user_id TEXT PRIMARY KEY,
  google_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  tier TEXT NOT NULL DEFAULT 'free',
  billing_period TEXT NOT NULL DEFAULT 'none',
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  session_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);
CREATE INDEX idx_sessions_expires ON sessions(expires_at);

CREATE TABLE favorites (
  user_id TEXT NOT NULL REFERENCES users(user_id),
  code TEXT NOT NULL,
  added_at TEXT NOT NULL,
  PRIMARY KEY (user_id, code)
);

CREATE TABLE subscriptions (
  user_id TEXT NOT NULL,
  tier TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  status TEXT NOT NULL,
  period_start TEXT NOT NULL,
  period_end TEXT NOT NULL,
  provider_ref TEXT,
  PRIMARY KEY (user_id)
);

CREATE TABLE valuation_snapshots (
  data_date TEXT NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  pe_ttm REAL,
  pb REAL,
  ps REAL,
  percentiles TEXT,
  temp TEXT,
  methodology TEXT,
  PRIMARY KEY (data_date, code)
);
CREATE INDEX idx_snap_date ON valuation_snapshots(data_date);

CREATE TABLE shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
CREATE INDEX idx_contact_created ON shipsite_contact_messages(created_at);

CREATE TABLE site_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL,
  path TEXT,
  name TEXT,
  payload TEXT
);
CREATE INDEX idx_events_created ON site_events(created_at);

-- Seed: the verified weekly snapshot the home table renders (data dates
-- 2026-11-27 for A-share indices, 2026-11-26 for the HK indices; verified
-- 2026-11-28). Percentiles are the near-10-year windows the page publishes.
INSERT INTO valuation_snapshots (data_date, code, name, pe_ttm, pb, ps, percentiles, temp, methodology) VALUES
  ('2026-11-27', '000300', '沪深300', 13.64, 1.35, NULL, '{"pe_pct_10y":69.0,"pb_pct_10y":24.3}', '正常', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '000905', '中证500', 26.92, 1.97, NULL, '{"pe_pct_10y":57.7,"pb_pct_10y":54.1}', '正常', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '000016', '上证50', 12.05, 1.27, NULL, '{"pe_pct_10y":92.1,"pb_pct_10y":62.0}', '极热', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '399001', '深证成指', 24.22, 2.18, NULL, '{"pe_pct_10y":32.5,"pb_pct_10y":15.7}', '正常', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '399006', '创业板指', 27.45, 3.86, NULL, '{"pe_pct_10y":6.8,"pb_pct_10y":17.2}', '极冷', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '000688', '科创50', 99.81, 6.73, NULL, '{"pe_pct_10y":71.5,"pb_pct_10y":76.2}', '偏热', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '000906', '中证800', 15.06, 1.44, NULL, '{"pe_pct_10y":65.3,"pb_pct_10y":29.4}', '正常', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-27', '000852', '中证1000', 35.71, 1.87, NULL, '{"pe_pct_10y":35.6,"pb_pct_10y":8.1}', '正常', 'PE/PB 为 TTM 口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-26', 'HSI', '恒生指数', 9.91, 1.05, NULL, '{"pe_pct_10y":38.3,"pb_pct_10y":32.6}', '正常', '恒生指数官网口径，近10年百分位，双源人工核对后周度发布'),
  ('2026-11-26', 'HSTECH', '恒生科技', 16.44, 1.75, NULL, '{"pe_pct_10y":1.5,"pb_pct_10y":0.3}', '极冷', '恒生指数官网口径，近10年百分位，双源人工核对后周度发布');
