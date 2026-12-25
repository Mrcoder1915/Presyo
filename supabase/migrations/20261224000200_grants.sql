-- New Supabase projects give the API roles no table access by default, so grant it here.
-- Row level security (see the init migration) still decides which rows each person gets.

-- Public reference data and prices.
grant select on regions, provinces, towns, markets, commodities, daily_prices to anon, authenticated;

-- A signed-in (including anonymous) person's own rows. Profile updates were granted per column already.
grant select on users, price_reports to authenticated;
grant select, insert, update, delete on price_alerts to authenticated;

-- Server jobs.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
