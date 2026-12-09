-- Follow-up hardening:
-- 1. public course outlines must work for signed-out visitors,
-- 2. quiz sessions must not consume attempts for empty quizzes,
-- 3. analytics/error rows must not be attributed to another user.

revoke execute on function public.get_course_outline(uuid) from public, anon;
grant execute on function public.get_course_outline(uuid) to anon, authenticated;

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
    and jsonb_typeof(metadata) = 'object'
    and (user_id is null or user_id = (select auth.uid()))
  );

drop policy if exists "client_error_events_insert" on public.client_error_events;
create policy "client_error_events_insert" on public.client_error_events
  for insert to anon, authenticated
  with check (
    char_length(message) between 1 and 2000
    and char_length(path) <= 500
    and jsonb_typeof(context) = 'object'
    and (user_id is null or user_id = (select auth.uid()))
  );

create or replace function public.start_quiz_session(p_quiz_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz public.quizzes;
  v_session public.quiz_sessions;
  v_used int;
  v_attempts_left int;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_active_user() then
    raise exception 'account_suspended';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'quiz_not_found';
  end if;
  if not public.has_lesson_access(v_quiz.lesson_id) and not public.is_admin() then
    raise exception 'no_access';
  end if;
  if not exists (
    select 1 from public.questions where quiz_id = p_quiz_id
  ) then
    raise exception 'quiz_not_ready';
  end if;

  select * into v_session
  from public.quiz_sessions
  where user_id = v_uid
    and quiz_id = p_quiz_id
    and status = 'active'
  order by attempt_no desc
  limit 1
  for update;

  if found then
    if v_session.expires_at > now() then
      select
        (
          select count(*)::int
          from public.quiz_sessions
          where user_id = v_uid and quiz_id = p_quiz_id and status <> 'active'
        )
        +
        (
          select count(*)::int
          from public.quiz_attempts
          where user_id = v_uid and quiz_id = p_quiz_id and session_id is null
        )
      into v_used;
      return to_jsonb(v_session) || jsonb_build_object(
        'attempts_used', v_used + 1,
        'attempts_left', greatest(0, 3 - v_used - 1)
      );
    end if;
    update public.quiz_sessions
    set status = 'expired'
    where id = v_session.id;
  end if;

  select
    (
      select count(*)::int
      from public.quiz_sessions
      where user_id = v_uid and quiz_id = p_quiz_id and status <> 'active'
    )
    +
    (
      select count(*)::int
      from public.quiz_attempts
      where user_id = v_uid and quiz_id = p_quiz_id and session_id is null
    )
  into v_used;

  if v_used >= 3 then
    raise exception 'attempt_limit_reached';
  end if;

  insert into public.quiz_sessions (
    user_id, quiz_id, attempt_no, started_at, expires_at, status
  )
  values (
    v_uid,
    p_quiz_id,
    v_used + 1,
    now(),
    now() + make_interval(mins => v_quiz.time_limit_minutes),
    'active'
  )
  returning * into v_session;

  v_attempts_left := greatest(0, 3 - v_used - 1);
  return to_jsonb(v_session) || jsonb_build_object(
    'attempts_used', v_used + 1,
    'attempts_left', v_attempts_left
  );
end;
$$;

create or replace function public.submit_quiz_session_attempt(
  p_session_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.quiz_sessions;
  v_quiz public.quizzes;
  v_total int;
  v_score int;
  v_attempt public.quiz_attempts;
  v_review jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_active_user() then
    raise exception 'account_suspended';
  end if;

  select * into v_session
  from public.quiz_sessions
  where id = p_session_id
  for update;

  if not found or v_session.user_id <> v_uid then
    raise exception 'quiz_session_not_found';
  end if;
  if v_session.status <> 'active' then
    raise exception 'quiz_session_closed';
  end if;
  if now() > v_session.expires_at + interval '15 seconds' then
    update public.quiz_sessions set status = 'expired' where id = v_session.id;
    raise exception 'quiz_time_expired';
  end if;

  select * into v_quiz from public.quizzes where id = v_session.quiz_id;
  if not found then
    raise exception 'quiz_not_found';
  end if;
  if not public.has_lesson_access(v_quiz.lesson_id) and not public.is_admin() then
    raise exception 'no_access';
  end if;

  select count(*) into v_total
  from public.questions where quiz_id = v_quiz.id;
  if v_total = 0 then
    raise exception 'quiz_not_ready';
  end if;

  select count(*) into v_score
  from public.questions q
  where q.quiz_id = v_quiz.id
    and public._answer_index(coalesce(p_answers, '{}'::jsonb), q.id) = q.correct_index;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'question_id', q.id,
        'correct_index', q.correct_index,
        'your_index', public._answer_index(coalesce(p_answers, '{}'::jsonb), q.id),
        'is_correct',
          public._answer_index(coalesce(p_answers, '{}'::jsonb), q.id) = q.correct_index,
        'explanation', q.explanation
      )
      order by q.sort_order
    ),
    '[]'::jsonb
  )
  into v_review
  from public.questions q
  where q.quiz_id = v_quiz.id;

  insert into public.quiz_attempts (
    user_id, quiz_id, session_id, attempt_no, score, total_questions, answers
  )
  values (
    v_uid,
    v_quiz.id,
    v_session.id,
    v_session.attempt_no,
    v_score,
    v_total,
    coalesce(p_answers, '{}'::jsonb)
  )
  returning * into v_attempt;

  update public.quiz_sessions
  set status = 'submitted', submitted_at = now(), attempt_id = v_attempt.id
  where id = v_session.id;

  return jsonb_build_object(
    'attempt', to_jsonb(v_attempt),
    'review', v_review
  );
end;
$$;

revoke execute on function public.start_quiz_session(uuid) from public, anon;
revoke execute on function public.submit_quiz_session_attempt(uuid, jsonb) from public, anon;
grant execute on function public.start_quiz_session(uuid) to authenticated;
grant execute on function public.submit_quiz_session_attempt(uuid, jsonb) to authenticated;
