-- Josiah Care Plus. A Care Circle is on Free (the owner and one more person)
-- or on Plus (everyone they invite, AI capture, reminders, the visit sheet and
-- the journey). Payments go through Stripe; its webhook tells the database
-- who has paid, through a secret like the reminder sender's. The app still has
-- no service key.
--
-- Nothing changes until the operator sets the day Plus begins:
--   update private.billing set plus_starts_at = '2027-01-01 00:00 America/New_York';
-- Until then, and for any Care Circle the operator comps, everyone has Plus.
-- Subscriptions are not care records, so they live in the private schema,
-- like pilot codes: no one can read or change them except through the
-- functions below.
--
-- To undo: supabase/rollbacks/20261219000000_plus.sql

create table private.billing (
  one_row boolean primary key default true check (one_row),
  plus_starts_at timestamptz,
  free_people integer not null default 2 check (free_people >= 1)
);
insert into private.billing default values;

-- The hash of the secret the payment webhook uses. The operator adds it once:
--   insert into private.billing_sender (secret_hash) values (sha256(convert_to('<BILLING_SECRET>', 'UTF8')));
create table private.billing_sender (
  secret_hash bytea primary key,
  created_at timestamptz not null default now()
);

create table private.subscriptions (
  family_id uuid primary key references public.families (id) on delete cascade,
  comped boolean not null default false,
  stripe_customer_id text check (char_length(stripe_customer_id) <= 100),
  stripe_subscription_id text check (char_length(stripe_subscription_id) <= 100),
  status text check (char_length(status) <= 40),
  billing_interval text check (billing_interval in ('month', 'year')),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  stripe_event_at timestamptz,
  updated_at timestamptz not null default now()
);

create function private.plus_enforced() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select plus_starts_at <= now() from private.billing), false)
$$;

-- Plus while Plus has not begun, when comped, or while a subscription is paid
-- up (a payment that is late still counts until the period it paid for ends).
create function private.has_plus(fam uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.plus_enforced() or exists (
    select 1 from private.subscriptions s
    where s.family_id = fam
      and (s.comped
           or (s.status in ('active', 'trialing', 'past_due') and coalesce(s.current_period_end, now()) >= now()))
  )
$$;

-- What the app shows about a Care Circle's plan. Members see the plan; only
-- owners see the details that manage it.
create function public.family_plan(family uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  s private.subscriptions;
  owner boolean := private.has_role(family, '{owner}');
begin
  if not private.is_member(family) then
    raise exception 'Not a member of this Care Circle' using errcode = '42501';
  end if;
  select * into s from private.subscriptions where family_id = family;
  return jsonb_build_object(
    'plus', private.has_plus(family),
    'enforced', private.plus_enforced(),
    'starts_at', (select plus_starts_at from private.billing),
    'free_people', (select free_people from private.billing),
    'people', (select count(*) from public.family_members m where m.family_id = family),
    'comped', coalesce(s.comped, false),
    'status', s.status,
    'interval', case when owner then s.billing_interval end,
    'renews_on', case when owner then s.current_period_end end,
    'cancels', case when owner then s.cancel_at_period_end end,
    'customer', case when owner then s.stripe_customer_id end
  );
end;
$$;

-- Called by the payment webhook with its secret. Older events never overwrite
-- newer ones, since Stripe may deliver them out of order.
create function public.record_subscription(
  secret text, family uuid, customer text, subscription text, sub_status text,
  sub_interval text, period_end timestamptz, cancelling boolean, event_at timestamptz
) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from private.billing_sender b where b.secret_hash = sha256(convert_to(coalesce(secret, ''), 'UTF8'))
  ) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.families f where f.id = family) then
    return; -- the Care Circle was deleted
  end if;
  insert into private.subscriptions as s
    (family_id, stripe_customer_id, stripe_subscription_id, status, billing_interval, current_period_end,
     cancel_at_period_end, stripe_event_at, updated_at)
  values (family, customer, subscription, sub_status, sub_interval, period_end, coalesce(cancelling, false), event_at, now())
  on conflict (family_id) do update set
    stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id,
    status = excluded.status,
    billing_interval = excluded.billing_interval,
    current_period_end = excluded.current_period_end,
    cancel_at_period_end = excluded.cancel_at_period_end,
    stripe_event_at = excluded.stripe_event_at,
    updated_at = now()
  where s.stripe_event_at is null or s.stripe_event_at <= excluded.stripe_event_at;
end;
$$;

-- Free means the owner and one more person. Inviting, or joining, past that
-- needs Plus; people already in a Care Circle always stay.
create function private.check_room() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  fam uuid := new.family_id;
  room integer := (select free_people from private.billing);
  taken integer;
begin
  if private.has_plus(fam) then
    return new;
  end if;
  taken := (select count(*) from public.family_members m where m.family_id = fam);
  if tg_table_name = 'invitations' then
    taken := taken + (
      select count(*) from public.invitations i
      where i.family_id = fam and i.accepted_at is null and i.revoked_at is null and i.expires_at >= now()
    );
  end if;
  if taken >= room then
    raise exception 'Josiah Care Free includes you and one more person. Upgrade to Josiah Care Plus to bring in your whole Care Circle.'
      using errcode = '22023';
  end if;
  return new;
end;
$$;

create trigger check_room before insert on public.invitations
  for each row execute function private.check_room();
create trigger check_room before insert on public.family_members
  for each row execute function private.check_room();

-- Reminders are part of Plus.
create or replace function public.reminder_data(secret text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_reminder_sender(secret) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', f.id,
      'time_zone', f.time_zone,
      'children', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) order by c.created_at), '[]') from public.children c where c.family_id = f.id),
      'devices', (
        select jsonb_agg(jsonb_build_object(
          'id', d.id, 'user_id', d.user_id, 'role', m.role, 'view_areas', m.view_areas, 'edit_areas', m.edit_areas,
          'visit_evening', d.visit_evening, 'visit_soon', d.visit_soon, 'night_feed', d.night_feed,
          'night_feed_at', to_char(d.night_feed_at, 'HH24:MI')))
        from public.push_devices d
        join public.family_members m on m.family_id = d.family_id and m.user_id = d.user_id
        where d.family_id = f.id
      ),
      'series', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', s.id, 'child_id', s.child_id, 'kind', s.kind, 'title', s.title, 'starts_on', s.starts_on,
          'start_time', to_char(s.start_time, 'HH24:MI'), 'every_weeks', s.every_weeks, 'ends_on', s.ends_on)), '[]')
        from public.visit_series s where s.family_id = f.id
      ),
      'visits', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', v.id, 'child_id', v.child_id, 'series_id', v.series_id, 'occurrence_date', v.occurrence_date,
          'kind', v.kind, 'title', v.title, 'date', v.date, 'time', to_char(v.time, 'HH24:MI'), 'cancelled', v.cancelled)), '[]')
        from public.visits v
        where v.family_id = f.id
          and (v.date between (now() at time zone f.time_zone)::date - 1 and (now() at time zone f.time_zone)::date + 2
               or v.occurrence_date between (now() at time zone f.time_zone)::date - 1 and (now() at time zone f.time_zone)::date + 2)
      ),
      'night_feeds', (
        select coalesce(jsonb_agg(jsonb_build_object('child_id', n.child_id, 'date', n.date)), '[]')
        from public.moments n
        where n.family_id = f.id and n.type = 'night_feed'
          and n.date >= (now() at time zone f.time_zone)::date - 1
      )
    ))
    from public.families f
    where exists (select 1 from public.push_devices d where d.family_id = f.id)
      and private.has_plus(f.id)
  ), '[]'::jsonb);
end;
$$;

revoke all on function private.plus_enforced, private.has_plus, private.check_room from public, anon;
grant execute on function private.plus_enforced, private.has_plus to authenticated;
revoke all on function public.family_plan, public.record_subscription from public;
grant execute on function public.family_plan to authenticated;
grant execute on function public.record_subscription to anon, authenticated;
