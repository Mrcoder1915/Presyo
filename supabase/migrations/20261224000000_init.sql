-- Presyo: initial schema (Supabase / PostgreSQL 15+ with PostGIS)

create schema if not exists extensions;
create extension if not exists postgis with schema extensions;
set search_path = public, extensions;

-- ---------------------------------------------------------------- Geography
-- Codes are PSA PSGC codes, stored as text to keep leading zeros.
create table regions (
  code text primary key,
  name text not null
);

create table provinces (
  code        text primary key,
  region_code text not null references regions,
  name        text not null
);

create table towns (
  code          text primary key,
  region_code   text not null references regions,
  province_code text references provinces,          -- null in Metro Manila
  name          text not null,
  is_city       boolean not null default false,
  center        geography(point, 4326) not null,
  boundary      geography(multipolygon, 4326)       -- optional, for point-in-town
);
create index towns_center_idx on towns using gist (center);
create index towns_boundary_idx on towns using gist (boundary);

create table markets (
  id                bigint generated always as identity primary key,
  town_code         text not null references towns,
  name              text not null,
  location          geography(point, 4326) not null,
  geofence_radius_m int not null default 200 check (geofence_radius_m between 50 and 1000),
  is_active         boolean not null default true,
  unique (town_code, name)
);
create index markets_location_idx on markets using gist (location);

-- ---------------------------------------------------------------- Commodities
create type commodity_category as enum ('meat', 'seafood', 'vegetables', 'rice', 'pantry');

create table commodities (
  id         bigint generated always as identity primary key,
  slug       text not null unique,
  category   commodity_category not null,
  name_en    text not null,
  name_tl    text not null,
  unit       text not null default 'kg' check (unit in ('kg', 'piece', 'liter', 'bottle', 'pack')),
  min_price  numeric(10,2) not null check (min_price > 0),   -- sanity bounds for submissions
  max_price  numeric(10,2) not null,
  is_staple  boolean not null default false,
  sort_order int not null default 0,
  check (max_price > min_price)
);

-- Maps a DA report row ("Belly (Liempo), Local") to one of our commodities.
create table commodity_aliases (
  source_label text primary key,
  commodity_id bigint not null references commodities
);

-- ---------------------------------------------------------------- Users
create table users (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  role         text not null default 'shopper' check (role in ('shopper', 'vendor', 'moderator')),
  home_town    text references towns,
  language     text not null default 'tl' check (language in ('en', 'tl')),
  push_token   text,
  is_banned    boolean not null default false,
  created_at   timestamptz not null default now()
);

create function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into users (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- ---------------------------------------------------------------- Price reports (raw)
create type price_source as enum ('da', 'community');
create type price_scope as enum ('market', 'town', 'province', 'region');
create type report_status as enum ('accepted', 'held', 'rejected');

create table price_reports (
  id            bigint generated always as identity primary key,
  source        price_source not null,
  commodity_id  bigint not null references commodities,
  price         numeric(10,2) not null check (price > 0),
  observed_on   date not null,
  -- Where the price applies. area_key = market id, or a PSGC town/province/region code.
  scope         price_scope not null,
  area_key      text not null,
  -- Community only. market_id is null in towns with no mapped market.
  town_code     text references towns,
  market_id     bigint references markets,
  user_id       uuid references users on delete set null,
  at_market     boolean not null default false,   -- decided by the server
  distance_m    int,                              -- we never keep the user's coordinates
  photo_path    text,
  client_id     uuid unique,                      -- makes resending from the outbox harmless
  status        report_status not null default 'accepted',
  -- DA only
  source_url    text,
  created_at    timestamptz not null default now(),
  check (source <> 'community' or (town_code is not null and scope in ('market', 'town')))
);

-- One community report per person, item, place and day (resubmitting corrects it).
create unique index one_report_per_day
  on price_reports (user_id, town_code, (coalesce(market_id, 0)), commodity_id, observed_on)
  where source = 'community';
-- Makes DA ingestion safe to re-run.
create unique index one_da_price_per_day
  on price_reports (scope, area_key, commodity_id, observed_on) where source = 'da';
create index price_reports_day_idx on price_reports (observed_on, commodity_id);

-- ---------------------------------------------------------------- Daily prices (what the app reads)
create table daily_prices (
  commodity_id bigint not null references commodities,
  scope        price_scope not null,
  area_key     text not null,
  source       price_source not null,
  price_date   date not null,
  price        numeric(10,2) not null,
  report_count int not null,
  is_verified  boolean not null,
  updated_at   timestamptz not null,
  primary key (commodity_id, scope, area_key, source, price_date)
);
create index daily_prices_area_idx on daily_prices (scope, area_key, price_date desc);

create table price_alerts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null default auth.uid() references users on delete cascade,
  town_code     text not null references towns,
  commodity_id  bigint not null references commodities,
  threshold_pct numeric(5,2) not null default 5 check (threshold_pct > 0),
  direction     text not null default 'both' check (direction in ('up', 'down', 'both')),
  last_sent_on  date,
  unique (user_id, town_code, commodity_id)
);

-- ---------------------------------------------------------------- Functions
create function ph_today() returns date language sql stable as
$$ select (now() at time zone 'Asia/Manila')::date $$;

-- Rebuild the summary for one day (optionally one commodity). Median resists bad entries.
create function refresh_daily_prices(p_date date, p_commodity bigint default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Serialise rebuilds so two submissions cannot collide.
  perform pg_advisory_xact_lock(hashtext('refresh_daily_prices'), (p_date - date '2000-01-01'));

  delete from daily_prices
   where price_date = p_date and (p_commodity is null or commodity_id = p_commodity);

  with accepted as (
    select * from price_reports r
     where r.observed_on = p_date and r.status = 'accepted'
       and (p_commodity is null or r.commodity_id = p_commodity)
  ), rows as (
    select commodity_id, scope, area_key, source, price, user_id, at_market, created_at
      from accepted
    union all                                  -- roll market reports up to the town
    select commodity_id, 'town'::price_scope, town_code, source, price, user_id, at_market, created_at
      from accepted where source = 'community' and scope = 'market'
  )
  insert into daily_prices
  select commodity_id, scope, area_key, source, p_date,
         round(percentile_cont(0.5) within group (order by price)::numeric, 2),
         count(*)::int,
         source = 'da' or bool_or(at_market),
         max(created_at)
    from rows
   group by commodity_id, scope, area_key, source;
end $$;

create function nearby_markets(p_lat float8, p_lng float8, p_limit int default 5)
returns table (market_id bigint, market_name text, town_code text, town_name text,
               province_name text, distance_m int)
language sql stable set search_path = public, extensions as $$
  with here as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography as g)
  select m.id, m.name, t.code, t.name, p.name, st_distance(m.location, here.g)::int
    from here, markets m
    join towns t on t.code = m.town_code
    left join provinces p on p.code = t.province_code
   where m.is_active
   order by m.location <-> (select g from here)
   limit least(greatest(p_limit, 1), 20)
$$;

-- Which city or municipality a GPS fix falls in.
create function town_at(p_lat float8, p_lng float8) returns text
language sql stable set search_path = public, extensions as $$
  select code from towns
   where st_intersects(boundary, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography)
   order by st_area(boundary) limit 1
$$;

-- One row per commodity: the most local price from the last 14 days, plus a 7-day trend.
-- price is null when nothing is known, so the app can ask for the first report.
create function get_prices(p_town text, p_market bigint default null)
returns table (commodity_id bigint, slug text, category commodity_category, name_en text,
               name_tl text, unit text, price numeric, source price_source, scope price_scope,
               is_verified boolean, report_count int, price_date date, updated_at timestamptz,
               trend text, change_pct numeric)
language sql stable set search_path = public as $$
  with areas as (
    select v.scope, v.area_key, v.rank
      from towns t,
      lateral (values ('market'::price_scope,
                       (select m.id::text from markets m where m.id = p_market and m.town_code = t.code), 1),
                      ('town', t.code, 2),
                      ('province', t.province_code, 3),
                      ('region', t.region_code, 4)) v(scope, area_key, rank)
     where t.code = p_town and v.area_key is not null
  )
  select c.id, c.slug, c.category, c.name_en, c.name_tl, c.unit,
         best.price, best.source, best.scope, best.is_verified, best.report_count,
         best.price_date, best.updated_at,
         case when prev.price is null then null
              when best.price > prev.price * 1.02 then 'up'
              when best.price < prev.price * 0.98 then 'down'
              else 'stable' end,
         round((best.price - prev.price) / prev.price * 100, 1)
    from commodities c
    left join lateral (
      select d.*
        from areas a
        join daily_prices d on d.scope = a.scope and d.area_key = a.area_key
       where d.commodity_id = c.id and d.price_date between ph_today() - 14 and ph_today()
       -- local beats wide; then newest; then verified community, DA, unverified
       order by a.rank, d.price_date desc,
                case when d.source = 'community' and d.is_verified then 1
                     when d.source = 'da' then 2 else 3 end
       limit 1
    ) best on true
    left join lateral (                        -- same source and area, about a week earlier
      select d.price
        from daily_prices d
       where d.commodity_id = c.id and d.scope = best.scope and d.area_key = best.area_key
         and d.source = best.source
         and d.price_date between best.price_date - 14 and best.price_date - 7
       order by d.price_date desc
       limit 1
    ) prev on true
   order by c.category, c.sort_order, c.name_en
$$;

-- The only way the app writes a price. Geofence and sanity checks happen here.
create function submit_price_report(
  p_town text, p_commodity bigint, p_price numeric, p_market bigint default null,
  p_lat float8 default null, p_lng float8 default null,
  p_accuracy_m float8 default null, p_photo_path text default null,
  p_observed_at timestamptz default null, p_client_id uuid default null)
returns table (report_id bigint, at_market boolean, status report_status)
language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare
  v_user uuid := auth.uid();
  v_seen timestamptz := coalesce(p_observed_at, now());
  v_today date;
  v_market markets;
  v_item commodities;
  v_dist int;
  v_at boolean := false;
  v_ref numeric;
  v_status report_status := 'accepted';
  v_id bigint;
begin
  if v_user is null or exists (select 1 from users where id = v_user and is_banned) then
    raise exception 'not allowed';
  end if;

  -- Offline reports keep the day they were seen, for up to 48 hours.
  if v_seen > now() + interval '5 minutes' or v_seen < now() - interval '48 hours' then
    raise exception 'observation too old';
  end if;
  v_today := (v_seen at time zone 'Asia/Manila')::date;

  if p_client_id is not null then
    return query select r.id, r.at_market, r.status from price_reports r
                  where r.client_id = p_client_id and r.user_id = v_user;
    if found then return; end if;
  end if;

  if not exists (select 1 from towns where code = p_town) then raise exception 'unknown town'; end if;
  if p_market is not null then
    select * into v_market from markets where id = p_market and town_code = p_town and is_active;
    if not found then raise exception 'unknown market'; end if;
  end if;
  select * into v_item from commodities where id = p_commodity;
  if not found then raise exception 'unknown commodity'; end if;

  if p_price is null or p_price < v_item.min_price or p_price > v_item.max_price then
    raise exception 'price out of range';
  end if;
  if p_photo_path is not null and p_photo_path not like v_user::text || '/%' then
    raise exception 'invalid photo path';
  end if;
  if (select count(*) from price_reports
       where user_id = v_user and created_at > now() - interval '1 day') >= 50 then
    raise exception 'daily report limit reached';
  end if;

  if p_market is not null and p_lat is not null and p_lng is not null then
    v_dist := st_distance(v_market.location,
                          st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography)::int;
    -- A vague GPS fix cannot prove presence.
    v_at := coalesce(p_accuracy_m <= 100, false) and v_dist <= v_market.geofence_radius_m;
  end if;

  -- Hold prices far from the recent local reference for a moderator.
  select g.price into v_ref from get_prices(p_town, p_market) g where g.commodity_id = p_commodity;
  if v_ref is not null and (p_price > v_ref * 1.6 or p_price < v_ref * 0.6) then
    v_status := 'held';
  end if;

  insert into price_reports as r (source, commodity_id, price, observed_on, scope, area_key,
                                  town_code, market_id, user_id, at_market, distance_m, photo_path,
                                  status, client_id)
  values ('community', p_commodity, p_price, v_today,
          case when p_market is null then 'town' else 'market' end::price_scope,
          coalesce(p_market::text, p_town),
          p_town, p_market, v_user, v_at, v_dist, p_photo_path, v_status, p_client_id)
  on conflict (user_id, town_code, (coalesce(market_id, 0)), commodity_id, observed_on)
    where source = 'community'
  do update set price = excluded.price, at_market = excluded.at_market,
                distance_m = excluded.distance_m,
                photo_path = coalesce(excluded.photo_path, r.photo_path),
                status = excluded.status, client_id = excluded.client_id, created_at = now()
  returning r.id into v_id;

  perform refresh_daily_prices(v_today, p_commodity);
  return query select v_id, v_at, v_status;
end $$;

-- Up to 30 days for one item, from every area that covers this market.
create function get_price_history(p_town text, p_commodity bigint, p_market bigint default null)
returns table (price_date date, scope price_scope, source price_source, price numeric,
               report_count int, is_verified boolean)
language sql stable set search_path = public as $$
  with areas as (
    select v.scope, v.area_key
      from towns t,
      lateral (values ('market'::price_scope,
                       (select m.id::text from markets m where m.id = p_market and m.town_code = t.code)),
                      ('town', t.code), ('province', t.province_code), ('region', t.region_code)) v(scope, area_key)
     where t.code = p_town and v.area_key is not null
  )
  select d.price_date, d.scope, d.source, d.price, d.report_count, d.is_verified
    from areas a join daily_prices d on d.scope = a.scope and d.area_key = a.area_key
   where d.commodity_id = p_commodity and d.price_date >= ph_today() - 30
   order by d.price_date desc, d.scope
$$;

-- ---------------------------------------------------------------- Moderation
create function is_moderator() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from users where id = auth.uid() and role = 'moderator' and not is_banned) $$;

create function list_held_reports()
returns table (report_id bigint, market_name text, item text, price numeric, observed_on date,
               at_market boolean, photo_path text, user_id uuid)
language sql stable security definer set search_path = public as $$
  select r.id, coalesce(m.name, t.name), c.name_en, r.price, r.observed_on, r.at_market, r.photo_path, r.user_id
    from price_reports r
    join towns t on t.code = r.town_code
    left join markets m on m.id = r.market_id
    join commodities c on c.id = r.commodity_id
   where r.status = 'held' and is_moderator()
   order by r.created_at
   limit 100
$$;

create function moderate_report(p_report bigint, p_approve boolean, p_ban boolean default false)
returns void language plpgsql security definer set search_path = public as $$
declare r price_reports;
begin
  if not is_moderator() then raise exception 'not allowed'; end if;
  update price_reports
     set status = case when p_approve then 'accepted' else 'rejected' end::report_status
   where id = p_report and source = 'community'
  returning * into r;
  if not found then raise exception 'unknown report'; end if;
  if p_ban then update users set is_banned = true where id = r.user_id; end if;
  perform refresh_daily_prices(r.observed_on, r.commodity_id);
end $$;

-- ---------------------------------------------------------------- Alerts
-- Alerts that should fire today: the local or DA price moved past the user's threshold.
create function due_alerts()
returns table (alert_id bigint, push_token text, language text, town_name text,
               name_en text, name_tl text, price numeric, change_pct numeric)
language sql stable security definer set search_path = public as $$
  select a.id, u.push_token, u.language, t.name, c.name_en, c.name_tl, g.price, g.change_pct
    from price_alerts a
    join users u on u.id = a.user_id and u.push_token is not null and not u.is_banned
    join towns t on t.code = a.town_code
    join commodities c on c.id = a.commodity_id
    join lateral (select * from get_prices(a.town_code) p where p.commodity_id = a.commodity_id) g on true
   where a.last_sent_on is distinct from ph_today()
     and g.price_date >= ph_today() - 1
     and abs(g.change_pct) >= a.threshold_pct
     and (a.direction = 'both' or (a.direction = 'up') = (g.change_pct > 0))
$$;

create function mark_alerts_sent(p_ids bigint[])
returns void language sql security definer set search_path = public as
$$ update price_alerts set last_sent_on = ph_today() where id = any(p_ids) $$;

-- ---------------------------------------------------------------- Account deletion
create function delete_my_account()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  delete from auth.users where id = auth.uid();   -- reports stay, without the user
end $$;

-- ---------------------------------------------------------------- DA ingestion
-- Replaces one day of DA prices for one area in a single transaction, so re-runs are safe.
-- p_rows: [{"source_label": "PORK|Belly (Liempo), Local", "price": 372.67}]
create function ingest_da_prices(p_date date, p_scope price_scope, p_area text, p_url text, p_rows jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from price_reports
   where source = 'da' and scope = p_scope and area_key = p_area and observed_on = p_date;
  insert into price_reports (source, commodity_id, price, observed_on, scope, area_key, source_url)
  select 'da', a.commodity_id, x.price, p_date, p_scope, p_area, p_url
    from jsonb_to_recordset(p_rows) x(source_label text, price numeric)
    join commodity_aliases a on a.source_label = x.source_label
   where x.price > 0;
  get diagnostics n = row_count;
  perform refresh_daily_prices(p_date);
  return n;
end $$;

-- ---------------------------------------------------------------- Security
alter table regions           enable row level security;
alter table provinces         enable row level security;
alter table towns             enable row level security;
alter table markets           enable row level security;
alter table commodities       enable row level security;
alter table commodity_aliases enable row level security;   -- server only
alter table users             enable row level security;
alter table price_reports     enable row level security;
alter table daily_prices      enable row level security;
alter table price_alerts      enable row level security;

create policy read_all on regions      for select using (true);
create policy read_all on provinces    for select using (true);
create policy read_all on towns        for select using (true);
create policy read_all on markets      for select using (true);
create policy read_all on commodities  for select using (true);
create policy read_all on daily_prices for select using (true);

create policy own_select on users for select using (id = auth.uid());
create policy own_update on users for update using (id = auth.uid()) with check (id = auth.uid());
-- Stop people from promoting or unbanning themselves.
revoke update on users from anon, authenticated;
grant update (display_name, home_town, language, push_token) on users to authenticated;

create policy own_reports on price_reports for select using (user_id = auth.uid());
create policy own_alerts on price_alerts for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke execute on function refresh_daily_prices(date, bigint) from public, anon, authenticated;
revoke execute on function
  submit_price_report(text, bigint, numeric, bigint, float8, float8, float8, text, timestamptz, uuid),
  list_held_reports(), moderate_report(bigint, boolean, boolean), delete_my_account()
  from public, anon;
grant execute on function
  submit_price_report(text, bigint, numeric, bigint, float8, float8, float8, text, timestamptz, uuid),
  list_held_reports(), moderate_report(bigint, boolean, boolean), delete_my_account()
  to authenticated;
revoke execute on function due_alerts(), mark_alerts_sent(bigint[]),
  ingest_da_prices(date, price_scope, text, text, jsonb) from public, anon, authenticated;
grant execute on function ingest_da_prices(date, price_scope, text, text, jsonb) to service_role;
grant execute on function refresh_daily_prices(date, bigint), due_alerts(), mark_alerts_sent(bigint[])
  to service_role;
