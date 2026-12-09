-- In-app notifications and admin analytics summary.

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('account_approved', 'system')),
  title text not null,
  body text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_notifications_user_idx
  on public.user_notifications (user_id, created_at desc);
create index if not exists user_notifications_unread_idx
  on public.user_notifications (user_id, created_at desc)
  where read_at is null;

alter table public.user_notifications enable row level security;

drop policy if exists "user_notifications_select_own" on public.user_notifications;
create policy "user_notifications_select_own" on public.user_notifications
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.user_notifications to authenticated;

create or replace function public.notify_account_approved()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    insert into public.user_notifications (user_id, kind, title, body)
    values (
      new.id,
      'account_approved',
      'تم تفعيل حسابك',
      'أهلاً بيك في منصة المستر. حسابك جاهز ويمكنك تفعيل كود الكورس والبدء في التعلم.'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists notify_account_approved on public.profiles;
create trigger notify_account_approved
  after update of status on public.profiles
  for each row execute function public.notify_account_approved();

revoke execute on function public.notify_account_approved() from public, anon, authenticated;

create or replace function public.mark_notification_read(p_notification_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.user_notifications
  set read_at = now()
  where id = p_notification_id
    and user_id = auth.uid()
    and read_at is null;
end;
$$;

revoke execute on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

create or replace function public.admin_analytics_summary(p_days int default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_days int := greatest(1, least(365, coalesce(p_days, 30)));
  v_since timestamptz := now() - make_interval(days => greatest(1, least(365, coalesce(p_days, 30))));
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  return jsonb_build_object(
    'days', v_days,
    'events', (
      select coalesce(
        jsonb_object_agg(event_name, count),
        '{}'::jsonb
      )
      from (
        select event_name, count(*)::int as count
        from public.analytics_events
        where created_at >= v_since
        group by event_name
      ) counts
    ),
    'unique_visitors', (
      select count(distinct anonymous_id)::int
      from public.analytics_events
      where created_at >= v_since and event_name = 'page_view'
    ),
    'funnel', jsonb_build_object(
      'visitors', (
        select count(distinct anonymous_id)::int
        from public.analytics_events
        where created_at >= v_since and event_name = 'page_view'
      ),
      'signup_started', (
        select count(distinct anonymous_id)::int
        from public.analytics_events
        where created_at >= v_since and event_name = 'signup_started'
      ),
      'signup_created', (
        select count(distinct anonymous_id)::int
        from public.analytics_events
        where created_at >= v_since and event_name = 'signup_created'
      ),
      'approved', (
        select count(distinct user_id)::int
        from public.user_notifications
        where created_at >= v_since and kind = 'account_approved'
      ),
      'code_redeemed', (
        select count(distinct user_id)::int
        from public.analytics_events
        where created_at >= v_since
          and event_name = 'code_redeem_success'
          and user_id is not null
      ),
      'started_lesson', (
        select count(distinct user_id)::int
        from public.analytics_events
        where created_at >= v_since
          and event_name = 'lesson_started'
          and user_id is not null
      ),
      'submitted_quiz', (
        select count(distinct user_id)::int
        from public.analytics_events
        where created_at >= v_since
          and event_name = 'quiz_submitted'
          and user_id is not null
      )
    )
  );
end;
$$;

revoke execute on function public.admin_analytics_summary(int) from public, anon;
grant execute on function public.admin_analytics_summary(int) to authenticated;
