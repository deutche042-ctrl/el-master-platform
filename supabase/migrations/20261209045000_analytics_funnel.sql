-- Funnel stages must be counted from the same visitor cohort instead of
-- mixing all authenticated users with the anonymous visitor denominator.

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

  return (
    with visitors as (
      select distinct anonymous_id
      from public.analytics_events
      where created_at >= v_since and event_name = 'page_view'
    ),
    stages as (
      select
        (select count(*)::int from visitors) as visitors,
        (
          select count(distinct e.anonymous_id)::int
          from public.analytics_events e
          join visitors v on v.anonymous_id = e.anonymous_id
          where e.created_at >= v_since and e.event_name = 'signup_started'
        ) as signup_started,
        (
          select count(distinct e.anonymous_id)::int
          from public.analytics_events e
          join visitors v on v.anonymous_id = e.anonymous_id
          where e.created_at >= v_since and e.event_name = 'signup_created'
        ) as signup_created,
        (
          select count(distinct e.anonymous_id)::int
          from public.analytics_events e
          join visitors v on v.anonymous_id = e.anonymous_id
          where e.created_at >= v_since and e.event_name = 'code_redeem_success'
        ) as code_redeemed,
        (
          select count(distinct e.anonymous_id)::int
          from public.analytics_events e
          join visitors v on v.anonymous_id = e.anonymous_id
          where e.created_at >= v_since and e.event_name = 'lesson_started'
        ) as started_lesson,
        (
          select count(distinct e.anonymous_id)::int
          from public.analytics_events e
          join visitors v on v.anonymous_id = e.anonymous_id
          where e.created_at >= v_since and e.event_name = 'quiz_submitted'
        ) as submitted_quiz
    )
    select jsonb_build_object(
      'days', v_days,
      'events', (
        select coalesce(jsonb_object_agg(event_name, count), '{}'::jsonb)
        from (
          select event_name, count(*)::int as count
          from public.analytics_events
          where created_at >= v_since
          group by event_name
        ) counts
      ),
      'unique_visitors', visitors,
      'funnel', jsonb_build_object(
        'visitors', visitors,
        'signup_started', signup_started,
        'signup_created', signup_created,
        'approved', (
          select count(distinct user_id)::int
          from public.user_notifications
          where created_at >= v_since and kind = 'account_approved'
        ),
        'code_redeemed', code_redeemed,
        'started_lesson', started_lesson,
        'submitted_quiz', submitted_quiz
      )
    )
    from stages
  );
end;
$$;

revoke execute on function public.admin_analytics_summary(int) from public, anon;
grant execute on function public.admin_analytics_summary(int) to authenticated;
