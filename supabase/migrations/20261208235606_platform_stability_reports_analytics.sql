-- Platform stability, server-authoritative quizzes, reporting and analytics.

-- ---------------------------------------------------------------------------
-- 1. Question skill tagging
-- ---------------------------------------------------------------------------
alter table public.questions
  add column if not exists skill_area text not null default 'other';

alter table public.questions
  drop constraint if exists questions_skill_area_check;
alter table public.questions
  add constraint questions_skill_area_check
  check (skill_area in ('grammar', 'vocabulary', 'reading', 'writing', 'other'));

-- ---------------------------------------------------------------------------
-- 2. Server-authoritative quiz sessions
-- ---------------------------------------------------------------------------
create table if not exists public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  attempt_no int4 not null check (attempt_no between 1 and 3),
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  status text not null default 'active'
    check (status in ('active', 'submitted', 'expired')),
  submitted_at timestamptz,
  attempt_id uuid,
  unique (user_id, quiz_id, attempt_no)
);

create index if not exists quiz_sessions_user_quiz_idx
  on public.quiz_sessions (user_id, quiz_id, started_at desc);
create index if not exists quiz_sessions_active_idx
  on public.quiz_sessions (user_id, quiz_id, expires_at)
  where status = 'active';

alter table public.quiz_sessions enable row level security;

drop policy if exists "quiz_sessions_select_own_or_admin" on public.quiz_sessions;
create policy "quiz_sessions_select_own_or_admin" on public.quiz_sessions
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

alter table public.quiz_attempts
  add column if not exists session_id uuid;
alter table public.quiz_attempts
  add column if not exists attempt_no int4 not null default 1;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'quiz_attempts_session_id_fkey'
  ) then
    alter table public.quiz_attempts
      add constraint quiz_attempts_session_id_fkey
      foreign key (session_id) references public.quiz_sessions (id)
      on delete set null;
  end if;
end $$;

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
      v_used := (
        select count(*)::int
        from public.quiz_sessions
        where user_id = v_uid and quiz_id = p_quiz_id and status <> 'active'
      );
      return to_jsonb(v_session) || jsonb_build_object(
        'attempts_used', v_used,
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

-- Keep the old RPC name so stale clients fail closed instead of bypassing limits.
create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  raise exception 'quiz_session_required';
end;
$$;

revoke execute on function public.start_quiz_session(uuid) from public, anon;
revoke execute on function public.submit_quiz_session_attempt(uuid, jsonb) from public, anon;
revoke execute on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.start_quiz_session(uuid) to authenticated;
grant execute on function public.submit_quiz_session_attempt(uuid, jsonb) to authenticated;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Suspended accounts must not read leaderboard or outline metadata
-- ---------------------------------------------------------------------------
create or replace function public.get_leaderboard(p_grade int default null)
returns table (
  user_id uuid,
  full_name text,
  grade_level int2,
  points int,
  quizzes_taken int,
  average_score int
)
language sql
stable
security definer
set search_path = public
as $$
  with best as (
    select
      a.user_id as uid,
      a.quiz_id as qid,
      max(round((a.score::numeric / nullif(a.total_questions, 0)) * 100)) as pct,
      count(*)::int as tries
    from public.quiz_attempts a
    group by a.user_id, a.quiz_id
  )
  select
    p.id,
    p.full_name,
    p.grade_level,
    coalesce(sum(b.pct), 0)::int as points,
    coalesce(sum(b.tries), 0)::int as quizzes_taken,
    coalesce(round(avg(b.pct)), 0)::int as average_score
  from public.profiles p
  join best b on b.uid = p.id
  where p.role = 'student'
    and p.status = 'active'
    and public.is_active_user()
    and (p_grade is null or p.grade_level = p_grade)
  group by p.id, p.full_name, p.grade_level
  order by points desc, average_score desc
  limit 25;
$$;

revoke execute on function public.get_leaderboard(int) from anon, public;
grant execute on function public.get_leaderboard(int) to authenticated;

create or replace function public.get_course_outline(p_course_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_modules jsonb;
  v_stats jsonb;
  v_active boolean := (auth.uid() is null or public.is_active_user());
  v_blocked boolean := exists (
    select 1 from public.course_blocks b
    where b.user_id = auth.uid() and b.course_id = p_course_id
  );
  v_block_reason text;
begin
  if auth.uid() is not null and not public.is_active_user() then
    return null;
  end if;

  if not exists (
    select 1 from public.courses
    where id = p_course_id and (is_published or public.is_admin())
  ) then
    return null;
  end if;

  select b.reason into v_block_reason
  from public.course_blocks b
  where b.user_id = auth.uid() and b.course_id = p_course_id;

  select coalesce(jsonb_agg(module_json order by module_order), '[]'::jsonb)
  into v_modules
  from (
    select
      m.sort_order as module_order,
      jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'sort_order', m.sort_order,
        'lessons', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', l.id,
                'title', l.title,
                'lesson_type', l.lesson_type,
                'duration_minutes', l.duration_minutes,
                'is_free_preview', l.is_free_preview,
                'sort_order', l.sort_order,
                'has_quiz', exists (
                  select 1 from public.quizzes q where q.lesson_id = l.id
                ),
                'quiz_id', (
                  select q.id from public.quizzes q where q.lesson_id = l.id limit 1
                ),
                'can_open', (
                  v_active
                  and not v_blocked
                  and (
                    l.is_free_preview
                    or public.has_course_access(p_course_id)
                    or exists (
                      select 1 from public.lesson_grants g
                      where g.user_id = auth.uid() and g.lesson_id = l.id
                    )
                  )
                )
              )
              order by l.sort_order
            )
            from public.lessons l
            where l.module_id = m.id
          ),
          '[]'::jsonb
        )
      ) as module_json
    from public.modules m
    where m.course_id = p_course_id
  ) modules_agg;

  select jsonb_build_object(
    'total_lessons', count(*)::int,
    'total_minutes', coalesce(sum(l.duration_minutes), 0)::int
  )
  into v_stats
  from public.lessons l
  join public.modules m on m.id = l.module_id
  where m.course_id = p_course_id;

  return jsonb_build_object(
    'modules', v_modules,
    'stats', v_stats,
    'blocked', v_blocked,
    'blocked_reason', v_block_reason
  );
end;
$$;

revoke execute on function public.get_course_outline(uuid) from public, anon;
grant execute on function public.get_course_outline(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Analytics events (no names, phones, emails or free-form PII)
-- ---------------------------------------------------------------------------
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  event_name text not null check (
    event_name in (
      'page_view', 'signup_started', 'signup_created', 'login_success',
      'course_viewed', 'code_redeem_attempt', 'code_redeem_success',
      'lesson_started', 'lesson_completed', 'quiz_started', 'quiz_submitted',
      'admin_approved'
    )
  ),
  anonymous_id text not null check (char_length(anonymous_id) between 4 and 120),
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  path text not null default '/' check (char_length(path) <= 500),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists analytics_events_created_idx
  on public.analytics_events (created_at desc);
create index if not exists analytics_events_name_created_idx
  on public.analytics_events (event_name, created_at desc);

alter table public.analytics_events enable row level security;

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
  );

drop policy if exists "analytics_admin_select" on public.analytics_events;
create policy "analytics_admin_select" on public.analytics_events
  for select to authenticated
  using (public.is_admin());

grant insert on public.analytics_events to anon, authenticated;
grant select on public.analytics_events to authenticated;
grant usage, select on sequence public.analytics_events_id_seq to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Admin audit log for destructive/high-impact actions
-- ---------------------------------------------------------------------------
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_audit_created_idx
  on public.admin_audit_log (created_at desc);
create index if not exists admin_audit_entity_idx
  on public.admin_audit_log (entity_type, entity_id, created_at desc);

alter table public.admin_audit_log enable row level security;

drop policy if exists "admin_audit_select" on public.admin_audit_log;
create policy "admin_audit_select" on public.admin_audit_log
  for select to authenticated
  using (public.is_admin());

create or replace function public.audit_admin_action()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and public.is_admin() then
    insert into public.admin_audit_log (
      actor_id, action, entity_type, entity_id, details
    )
    values (
      auth.uid(),
      lower(tg_op),
      tg_table_name,
      coalesce(
        case when tg_op = 'DELETE' then (to_jsonb(old) ->> 'id') else (to_jsonb(new) ->> 'id') end,
        ''
      ),
      jsonb_build_object(
        'old', case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) else null end,
        'new', case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) else null end
      )
    );
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke execute on function public.audit_admin_action() from public, anon, authenticated;

do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'courses', 'modules', 'lessons', 'quizzes', 'questions',
    'enrollment_codes', 'enrollments', 'profiles', 'course_blocks'
  ]
  loop
    execute format(
      'drop trigger if exists audit_admin_action on public.%I',
      v_table
    );
    execute format(
      'create trigger audit_admin_action after insert or update or delete on public.%I
       for each row execute function public.audit_admin_action()',
      v_table
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Student performance and weak-skill reporting
-- ---------------------------------------------------------------------------
create or replace function public.admin_search_students(
  p_search text default null,
  p_grade int default null,
  p_status text default null,
  p_page int default 1,
  p_page_size int default 12
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_page_size int := greatest(1, least(100, coalesce(p_page_size, 12)));
  v_total int;
  v_items jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  select count(*)::int
  into v_total
  from public.profiles p
  where p.role = 'student'
    and (p_grade is null or p.grade_level = p_grade)
    and (p_status is null or p.status = p_status)
    and (
      p_search is null
      or trim(p_search) = ''
      or p.full_name ilike '%' || trim(p_search) || '%'
      or p.phone ilike '%' || trim(p_search) || '%'
    );

  select coalesce(jsonb_agg(item order by created_at desc), '[]'::jsonb)
  into v_items
  from (
    select
      p.created_at,
      jsonb_build_object(
        'id', p.id,
        'full_name', p.full_name,
        'phone', p.phone,
        'grade_level', p.grade_level,
        'role', p.role,
        'status', p.status,
        'suspended_at', p.suspended_at,
        'suspended_reason', p.suspended_reason,
        'active_session_id', p.active_session_id,
        'created_at', p.created_at,
        'enrollments', coalesce(
          (
            select jsonb_agg(
              jsonb_build_object(
                'id', e.id,
                'user_id', e.user_id,
                'course_id', e.course_id,
                'source', e.source,
                'status', e.status,
                'enrolled_at', e.enrolled_at,
                'expires_at', e.expires_at,
                'course', jsonb_build_object(
                  'id', c.id,
                  'title', c.title,
                  'description', c.description,
                  'grade_level', c.grade_level,
                  'course_type', c.course_type,
                  'thumbnail_url', c.thumbnail_url,
                  'is_free', c.is_free,
                  'is_published', c.is_published,
                  'term', c.term,
                  'sort_order', c.sort_order,
                  'created_at', c.created_at
                )
              )
              order by e.enrolled_at desc
            )
            from public.enrollments e
            join public.courses c on c.id = e.course_id
            where e.user_id = p.id and e.status = 'active'
          ),
          '[]'::jsonb
        ),
        'attempts_count', (
          select count(*)::int from public.quiz_attempts a where a.user_id = p.id
        ),
        'average_score', coalesce(
          (
            select round(avg(
              case when a.total_questions > 0
                then a.score::numeric / a.total_questions * 100
                else 0
              end
            ))::int
            from public.quiz_attempts a
            where a.user_id = p.id
          ),
          0
        ),
        'completed_lessons', (
          select count(*)::int
          from public.lesson_progress lp
          where lp.user_id = p.id and lp.completed
        )
      ) as item
    from public.profiles p
    where p.role = 'student'
      and (p_grade is null or p.grade_level = p_grade)
      and (p_status is null or p.status = p_status)
      and (
        p_search is null
        or trim(p_search) = ''
        or p.full_name ilike '%' || trim(p_search) || '%'
        or p.phone ilike '%' || trim(p_search) || '%'
      )
    order by p.created_at desc
    limit v_page_size
    offset (v_page - 1) * v_page_size
  ) rows;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'pageSize', v_page_size
  );
end;
$$;

revoke execute on function public.admin_search_students(text, int, text, int, int)
  from public, anon;
grant execute on function public.admin_search_students(text, int, text, int, int)
  to authenticated;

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
      a.answers
    from public.quiz_attempts a
    where a.user_id = p_user_id
    order by a.quiz_id, a.score::numeric / nullif(a.total_questions, 0) desc
  ),
  skill_rows as (
    select
      q.skill_area,
      count(*)::int as attempted,
      count(*) filter (
        where public._answer_index(a.answers, q.id) = q.correct_index
      )::int as correct,
      round(
        (
          count(*) filter (
            where public._answer_index(a.answers, q.id) = q.correct_index
          )::numeric
          / nullif(count(*), 0)
        ) * 100
      )::int as accuracy
    from best_attempts a
    join public.questions q on q.quiz_id = a.quiz_id
    group by q.skill_area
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
    select *
    from skill_rows
    order by accuracy asc, attempted desc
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

revoke execute on function public.admin_student_performance(uuid) from public, anon;
grant execute on function public.admin_student_performance(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Content readiness by course (warnings only, publishing stays allowed)
-- ---------------------------------------------------------------------------
create or replace function public.admin_content_gaps()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  return jsonb_build_object(
    'pdf_lessons', (select count(*)::int from public.lessons where lesson_type = 'pdf'),
    'pdf_missing', (
      select count(*)::int from public.lessons
      where lesson_type = 'pdf' and (pdf_url is null or trim(pdf_url) = '')
    ),
    'video_lessons', (
      select count(*)::int from public.lessons
      where lesson_type in ('explanation', 'homework_solution')
    ),
    'video_missing', (
      select count(*)::int from public.lessons
      where lesson_type in ('explanation', 'homework_solution')
        and (video_ref is null or trim(video_ref) = '')
    ),
    'sample_videos', (
      select count(*)::int from public.lessons
      where video_ref ilike '%interactive-examples.mdn.mozilla.net%'
         or video_ref ilike '%media.w3.org/2010/05/sintel%'
         or video_ref ilike '%test-videos.co.uk%'
    ),
    'published_courses', (select count(*)::int from public.courses where is_published),
    'courses_without_quiz', (
      select count(*)::int from public.courses c
      where c.is_published
        and not exists (
          select 1
          from public.quizzes q
          join public.lessons l on l.id = q.lesson_id
          join public.modules m on m.id = l.module_id
          where m.course_id = c.id
        )
    ),
    'courses_without_preview', (
      select count(*)::int from public.courses c
      where c.is_published
        and not exists (
          select 1
          from public.lessons l
          join public.modules m on m.id = l.module_id
          where m.course_id = c.id and l.is_free_preview
        )
    ),
    'courses', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'course_id', c.id,
            'title', c.title,
            'is_published', c.is_published,
            'missing_video', coalesce(v.missing_video, 0),
            'missing_pdf', coalesce(p.missing_pdf, 0),
            'missing_quiz', not exists (
              select 1
              from public.quizzes q
              join public.lessons l on l.id = q.lesson_id
              join public.modules m on m.id = l.module_id
              where m.course_id = c.id
            ),
            'sample_videos', coalesce(v.sample_videos, 0),
            'readiness_score', greatest(
              0,
              100
              - coalesce(v.missing_video, 0) * 12
              - coalesce(p.missing_pdf, 0) * 8
              - case when exists (
                  select 1
                  from public.quizzes q
                  join public.lessons l on l.id = q.lesson_id
                  join public.modules m on m.id = l.module_id
                  where m.course_id = c.id
                ) then 0 else 25 end
            )
          )
          order by c.grade_level, c.sort_order
        )
        from public.courses c
        left join lateral (
          select
            count(*) filter (
              where l.lesson_type in ('explanation', 'homework_solution')
                and (l.video_ref is null or trim(l.video_ref) = '')
            )::int as missing_video,
            count(*) filter (
              where l.video_ref ilike '%interactive-examples.mdn.mozilla.net%'
                 or l.video_ref ilike '%media.w3.org/2010/05/sintel%'
                 or l.video_ref ilike '%test-videos.co.uk%'
            )::int as sample_videos
          from public.lessons l
          join public.modules m on m.id = l.module_id
          where m.course_id = c.id
        ) v on true
        left join lateral (
          select count(*) filter (
            where l.lesson_type = 'pdf' and (l.pdf_url is null or trim(l.pdf_url) = '')
          )::int as missing_pdf
          from public.lessons l
          join public.modules m on m.id = l.module_id
          where m.course_id = c.id
        ) p on true
      ),
      '[]'::jsonb
    )
  );
end;
$$;

revoke execute on function public.admin_content_gaps() from public, anon;
grant execute on function public.admin_content_gaps() to authenticated;
