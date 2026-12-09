-- PostgreSQL repetition counts are limited to 255, so keep the path length
-- check separate from the character whitelist regex.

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
