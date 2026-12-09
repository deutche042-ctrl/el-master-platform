-- Keep the client timer independent of a skewed local clock and preserve the
-- server-side 15-second submission grace period when a session is resumed.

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
    if v_session.expires_at + interval '15 seconds' > now() then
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
        'server_now', now(),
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
    'server_now', now(),
    'attempts_used', v_used + 1,
    'attempts_left', v_attempts_left
  );
end;
$$;

revoke execute on function public.start_quiz_session(uuid) from public, anon;
grant execute on function public.start_quiz_session(uuid) to authenticated;
