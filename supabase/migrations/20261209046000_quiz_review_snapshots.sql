-- Preserve the answer key and skill area at submission time so later content
-- edits do not rewrite historical student reports.

alter table public.quiz_attempts
  add column if not exists review_snapshot jsonb;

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
        'explanation', q.explanation,
        'skill_area', q.skill_area
      )
      order by q.sort_order
    ),
    '[]'::jsonb
  )
  into v_review
  from public.questions q
  where q.quiz_id = v_quiz.id;

  insert into public.quiz_attempts (
    user_id, quiz_id, session_id, attempt_no, score, total_questions, answers,
    review_snapshot
  )
  values (
    v_uid,
    v_quiz.id,
    v_session.id,
    v_session.attempt_no,
    v_score,
    v_total,
    coalesce(p_answers, '{}'::jsonb),
    v_review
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

create or replace function public.admin_student_performance(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_payload jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  with best_attempts as (
    select distinct on (a.quiz_id)
      a.id,
      a.quiz_id,
      a.answers,
      a.review_snapshot
    from public.quiz_attempts a
    where a.user_id = p_user_id
    order by
      a.quiz_id,
      a.score::numeric / nullif(a.total_questions, 0) desc,
      a.completed_at desc
  ),
  skill_rows as (
    select
      skill_area,
      count(*)::int as attempted,
      count(*) filter (where is_correct)::int as correct,
      round(
        (count(*) filter (where is_correct)::numeric / nullif(count(*), 0)) * 100
      )::int as accuracy
    from (
      select
        review.value ->> 'skill_area' as skill_area,
        coalesce((review.value ->> 'is_correct')::boolean, false) as is_correct
      from best_attempts a
      cross join lateral jsonb_array_elements(a.review_snapshot) review
      where a.review_snapshot is not null
      union all
      select
        q.skill_area::text,
        public._answer_index(a.answers, q.id) = q.correct_index
      from best_attempts a
      join public.questions q on q.quiz_id = a.quiz_id
      where a.review_snapshot is null
    ) rows
    where skill_area is not null
    group by skill_area
  ),
  attempt_rows as (
    select
      count(*)::int as attempts_count,
      coalesce(round(avg(
        case when total_questions > 0 then score::numeric / total_questions * 100 else 0 end
      )), 0)::int as average_score,
      coalesce(max(
        case when total_questions > 0 then round(score::numeric / total_questions * 100) else 0 end
      ), 0)::int as best_score
    from public.quiz_attempts
    where user_id = p_user_id
  ),
  ordered_skills as (
    select * from skill_rows order by accuracy asc, attempted desc
  )
  select jsonb_build_object(
    'attempts_count', a.attempts_count,
    'average_score', a.average_score,
    'best_score', a.best_score,
    'completed_lessons', (
      select count(*)::int
      from public.lesson_progress p
      where p.user_id = p_user_id and p.completed
    ),
    'skills', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'skill_area', s.skill_area,
            'attempted', s.attempted,
            'correct', s.correct,
            'accuracy', s.accuracy
          )
          order by s.accuracy desc
        )
        from skill_rows s
      ),
      '[]'::jsonb
    ),
    'weakest_skills', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'skill_area', s.skill_area,
            'attempted', s.attempted,
            'correct', s.correct,
            'accuracy', s.accuracy
          )
          order by s.accuracy asc
        )
        from (
          select * from ordered_skills where attempted >= 2 limit 2
        ) s
      ),
      '[]'::jsonb
    )
  )
  into v_payload
  from attempt_rows a;

  return v_payload;
end;
$$;

revoke execute on function public.submit_quiz_session_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_quiz_session_attempt(uuid, jsonb) to authenticated;
revoke execute on function public.admin_student_performance(uuid) from public, anon;
grant execute on function public.admin_student_performance(uuid) to authenticated;
