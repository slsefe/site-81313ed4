-- Every first-party event stores the build environment it came from
-- ("production" | "preview"), so production visits and preview/QA traffic
-- never mix when the conversion funnel is read, and the backend stops
-- dropping the environment field the beacons already send. Older rows keep
-- NULL (they were all production rows: the old beacon only fired in
-- production builds).
ALTER TABLE site_events ADD COLUMN environment TEXT;
