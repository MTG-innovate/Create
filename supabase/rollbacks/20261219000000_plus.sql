-- Undoes supabase/migrations/20261219000000_plus.sql. Only for a deliberate
-- rollback by the operator: every subscription record goes, everyone has every
-- feature again, and reminders go back to every family with a phone set up.
-- tests/db/plus.test.ts runs this to prove it works.

drop trigger check_room on public.invitations;
drop trigger check_room on public.family_members;
drop function private.check_room();
drop function public.record_subscription(text, uuid, text, text, text, text, timestamptz, boolean, timestamptz);
drop function public.family_plan(uuid);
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
  ), '[]'::jsonb);
end;
$$;
drop function private.has_plus(uuid);
drop function private.plus_enforced();
drop table private.subscriptions;
drop table private.billing_sender;
drop table private.billing;
