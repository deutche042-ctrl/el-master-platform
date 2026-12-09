-- Analytics are inserted directly by the browser. Restrict writable columns
-- and validate payload shape so client code or a crafted REST call cannot
-- forge identity, timestamps, free-form metadata, or arbitrary paths.

create or replace function public.analytics_metadata_is_safe(p_metadata jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    when jsonb_typeof(p_metadata) <> 'object' then false
    else
      pg_column_size(p_metadata) <= 4096
      and not exists (
        select 1
        from jsonb_each(p_metadata) entry
        where entry.key not in (
          'course_id', 'lesson_id', 'quiz_id', 'attempt', 'scope',
          'grade_level', 'result', 'reason', 'source'
        )
        or jsonb_typeof(entry.value) not in ('string', 'number', 'boolean', 'null')
      )
      and not exists (
        select 1
        from jsonb_each_text(p_metadata) entry
        where char_length(entry.value) > 200
      )
  end;
$$;

drop policy if exists "analytics_insert_public" on public.analytics_events;
create policy "analytics_insert_public" on public.analytics_events
  for insert to anon, authenticated
  with check (
    event_name in (
      'page_view', 'signup_started', 'signup_created', 'login_success',
      'course_viewed', 'code_redeem_attempt', 'code_redeem_success',
      'lesson_started', 'lesson_completed', 'quiz_started', 'quiz_submitted',
      'admin_approved'
    )
    and anonymous_id ~ '^[A-Za-z0-9_-]{8,120}$'
    and char_length(path) <= 500
    and path ~ '^/[A-Za-z0-9/_.%-]*$'
    and public.analytics_metadata_is_safe(metadata)
    and (user_id is null or user_id = (select auth.uid()))
  );

revoke insert on public.analytics_events from anon, authenticated;
grant insert (event_name, anonymous_id, user_id, path, metadata)
  on public.analytics_events to anon, authenticated;

drop policy if exists "client_error_events_insert" on public.client_error_events;
create policy "client_error_events_insert" on public.client_error_events
  for insert to anon, authenticated
  with check (
    char_length(message) between 1 and 2000
    and char_length(path) <= 500
    and jsonb_typeof(context) = 'object'
    and pg_column_size(context) <= 8192
    and (user_id is null or user_id = (select auth.uid()))
  );

revoke insert on public.client_error_events from anon, authenticated;
grant insert (user_id, message, stack, path, context)
  on public.client_error_events to anon, authenticated;
