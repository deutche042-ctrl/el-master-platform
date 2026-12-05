-- ============================================================================
-- 002 — Account status, suspension and admin control RPCs
-- Every student-facing function now refuses suspended accounts, and the
-- platform admins get audited, SECURITY DEFINER entry points to manage them.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Column additions
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists status text not null default 'active';
alter table public.profiles
  add column if not exists suspended_at timestamptz;
alter table public.profiles
  add column if not exists suspended_reason text;

do $$
begin
  alter table public.profiles
    drop constraint if exists profiles_status_check;
  alter table public.profiles
    add constraint profiles_status_check
    check (status in ('active', 'suspended'));
end;
$$;

create index if not exists profiles_status_idx
  on public.profiles (status, role, grade_level);

-- ---------------------------------------------------------------------------
-- Helper: is the caller an active account?
-- ---------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and status = 'active'
  );
$$;

-- Suspended accounts keep read access to the public catalogue but lose any
-- entitlement to lessons, progress and quiz submission.
create or replace function public.has_course_access(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.courses c
    where c.id = p_course_id
      and c.is_published
      and (auth.uid() is null or public.is_active_user())
      and (
        c.is_free
        or exists (
          select 1 from public.enrollments e
          where e.course_id = c.id
            and e.user_id = auth.uid()
            and e.status = 'active'
            and (e.expires_at is null or e.expires_at > now())
        )
      )
  );
$$;

create or replace function public.has_lesson_access(p_lesson_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.lessons l
    join public.modules m on m.id = l.module_id
    join public.courses c on c.id = m.course_id
    where l.id = p_lesson_id
      and c.is_published
      and (auth.uid() is null or public.is_active_user())
      and (
        l.is_free_preview
        or public.has_course_access(c.id)
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Student-facing RPCs: refuse suspended accounts
-- ---------------------------------------------------------------------------

create or replace function public.update_my_profile(
  p_full_name text default null,
  p_phone text default null,
  p_grade_level int2 default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_active_user() then
    raise exception 'account_suspended';
  end if;
  if p_phone is not null and trim(p_phone) !~ '^[0-9]{10,15}$' then
    raise exception 'invalid_phone';
  end if;
  if p_grade_level is not null and p_grade_level not in (1, 2, 3) then
    raise exception 'invalid_grade';
  end if;

  update public.profiles
  set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    phone = coalesce(nullif(trim(p_phone), ''), phone),
    grade_level = coalesce(p_grade_level, grade_level)
  where id = auth.uid()
  returning * into v_profile;

  return v_profile;
exception
  when unique_violation then
    raise exception 'phone_already_registered';
end;
$$;

create or replace function public.set_active_session(p_session_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  if not public.is_active_user() then
    raise exception 'account_suspended';
  end if;
  update public.profiles
  set active_session_id = left(p_session_id, 128)
  where id = auth.uid();
end;
$$;

create or replace function public.redeem_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code public.enrollment_codes;
  v_enrollment public.enrollments;
  v_existing boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'unauthenticated');
  end if;

  if not public.is_active_user() then
    return jsonb_build_object('success', false, 'error', 'suspended');
  end if;

  if p_code is null or length(trim(p_code)) = 0 then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;

  select * into v_code
  from public.enrollment_codes
  where code = upper(trim(p_code))
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'not_found');
  end if;

  if v_code.is_used then
    return jsonb_build_object('success', false, 'error', 'used');
  end if;

  if v_code.expires_at is not null and v_code.expires_at < now() then
    return jsonb_build_object('success', false, 'error', 'expired');
  end if;

  select * into v_enrollment
  from public.enrollments
  where user_id = v_uid and course_id = v_code.course_id;

  v_existing := found;

  if v_existing
     and v_enrollment.status = 'active'
     and (v_enrollment.expires_at is null or v_enrollment.expires_at > now())
  then
    return jsonb_build_object('success', false, 'error', 'already_enrolled');
  end if;

  update public.enrollment_codes
  set is_used = true, used_by = v_uid, used_at = now()
  where id = v_code.id;

  if v_existing then
    update public.enrollments
    set status = 'active',
        source = 'code',
        enrolled_at = now(),
        expires_at = null
    where id = v_enrollment.id;
  else
    insert into public.enrollments (user_id, course_id, source, status)
    values (v_uid, v_code.course_id, 'code', 'active');
  end if;

  return jsonb_build_object('success', true, 'course_id', v_code.course_id);
end;
$$;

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
  select
    p.id,
    p.full_name,
    p.grade_level,
    coalesce(
      sum(round((a.score::numeric / nullif(a.total_questions, 0)) * 100)),
      0
    )::int as points,
    count(a.id)::int as quizzes_taken,
    coalesce(
      round(avg((a.score::numeric / nullif(a.total_questions, 0)) * 100)),
      0
    )::int as average_score
  from public.profiles p
  join public.quiz_attempts a on a.user_id = p.id
  where p.role = 'student'
    and p.status = 'active'
    and (p_grade is null or p.grade_level = p_grade)
  group by p.id, p.full_name, p.grade_level
  order by points desc, average_score desc
  limit 25;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPC: suspend / reinstate a student account
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_student_status(
  p_user_id uuid,
  p_status text,
  p_reason text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text := lower(trim(coalesce(p_status, '')));
  v_profile public.profiles;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  if v_status not in ('active', 'suspended') then
    raise exception 'invalid_status';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'invalid_target';
  end if;

  select * into v_profile
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'student_not_found';
  end if;
  if v_profile.role <> 'student' then
    raise exception 'invalid_target';
  end if;

  update public.profiles
  set
    status = v_status,
    suspended_at = case when v_status = 'suspended' then now() else null end,
    suspended_reason = case
      when v_status = 'suspended' then nullif(trim(coalesce(p_reason, '')), '')
      else null
    end,
    -- Force the student's open session to die: the Realtime guard treats any
    -- different marker as a conflicting login and signs the device out.
    active_session_id = case when v_status = 'suspended' then 'suspended' else null end
  where id = p_user_id
  returning * into v_profile;

  return v_profile;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPC: edit a student's identity fields
-- ---------------------------------------------------------------------------

create or replace function public.admin_update_student(
  p_user_id uuid,
  p_full_name text default null,
  p_phone text default null,
  p_grade_level int2 default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  if p_phone is not null and trim(p_phone) !~ '^[0-9]{10,15}$' then
    raise exception 'invalid_phone';
  end if;
  if p_grade_level is not null and p_grade_level not in (1, 2, 3) then
    raise exception 'invalid_grade';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'student_not_found';
  end if;
  if v_profile.role <> 'student' then
    raise exception 'invalid_target';
  end if;

  update public.profiles
  set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    phone = coalesce(nullif(trim(p_phone), ''), phone),
    grade_level = coalesce(p_grade_level, grade_level)
  where id = p_user_id
  returning * into v_profile;

  return v_profile;
exception
  when unique_violation then
    raise exception 'phone_already_registered';
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPC: drop every open session for a student
-- ---------------------------------------------------------------------------

create or replace function public.admin_reset_student_session(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  select role into v_role from public.profiles where id = p_user_id;
  if not found then
    raise exception 'student_not_found';
  end if;
  if v_role <> 'student' then
    raise exception 'invalid_target';
  end if;

  -- A non-null sentinel is required: the Realtime guard only reacts to a
  -- different marker, so clearing the column would leave the device signed in.
  update public.profiles
  set active_session_id = 'revoked'
  where id = p_user_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPC: dashboard overview in a single round trip
-- ---------------------------------------------------------------------------

create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  select jsonb_build_object(
    'students_total', (select count(*) from public.profiles where role = 'student'),
    'students_active', (select count(*) from public.profiles where role = 'student' and status = 'active'),
    'students_suspended', (select count(*) from public.profiles where role = 'student' and status = 'suspended'),
    'enrollments_active', (select count(*) from public.enrollments where status = 'active'),
    'enrollments_revoked', (select count(*) from public.enrollments where status = 'revoked'),
    'codes_total', (select count(*) from public.enrollment_codes),
    'codes_available', (select count(*) from public.enrollment_codes where not is_used),
    'courses_total', (select count(*) from public.courses),
    'courses_published', (select count(*) from public.courses where is_published),
    'lessons_total', (select count(*) from public.lessons),
    'quizzes_total', (select count(*) from public.quizzes),
    'questions_total', (select count(*) from public.questions),
    'attempts_total', (select count(*) from public.quiz_attempts),
    'by_grade', coalesce((
      select jsonb_agg(
        jsonb_build_object('grade_level', g.grade_level, 'students', g.total)
        order by g.grade_level
      )
      from (
        select grade_level, count(*)::int as total
        from public.profiles
        where role = 'student'
        group by grade_level
      ) g
    ), '[]'::jsonb),
    'recent_students', coalesce((
      select jsonb_agg(row_json order by created_at desc)
      from (
        select
          jsonb_build_object(
            'id', id,
            'full_name', full_name,
            'phone', phone,
            'grade_level', grade_level,
            'status', status,
            'created_at', created_at
          ) as row_json,
          created_at
        from public.profiles
        where role = 'student'
        order by created_at desc
        limit 6
      ) recent
    ), '[]'::jsonb),
    'recent_attempts', coalesce((
      select jsonb_agg(row_json order by completed_at desc)
      from (
        select
          jsonb_build_object(
            'id', a.id,
            'full_name', p.full_name,
            'quiz_title', q.title,
            'score', a.score,
            'total_questions', a.total_questions,
            'completed_at', a.completed_at
          ) as row_json,
          a.completed_at
        from public.quiz_attempts a
        join public.profiles p on p.id = a.user_id
        join public.quizzes q on q.id = a.quiz_id
        order by a.completed_at desc
        limit 6
      ) attempts
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPC: one student's full record
-- ---------------------------------------------------------------------------

create or replace function public.admin_student_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_profile public.profiles;
  v_email text;
  v_result jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  select * into v_profile from public.profiles where id = p_user_id;
  if not found then
    raise exception 'student_not_found';
  end if;

  select email into v_email from auth.users where id = p_user_id;

  select jsonb_build_object(
    'profile', jsonb_build_object(
      'id', v_profile.id,
      'full_name', v_profile.full_name,
      'phone', v_profile.phone,
      'grade_level', v_profile.grade_level,
      'role', v_profile.role,
      'status', v_profile.status,
      'suspended_at', v_profile.suspended_at,
      'suspended_reason', v_profile.suspended_reason,
      'active_session_id', v_profile.active_session_id,
      'created_at', v_profile.created_at,
      'email', v_email
    ),
    'enrollments', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', e.id,
          'course_id', e.course_id,
          'course_title', c.title,
          'grade_level', c.grade_level,
          'source', e.source,
          'status', e.status,
          'enrolled_at', e.enrolled_at,
          'expires_at', e.expires_at
        )
        order by e.enrolled_at desc
      )
      from public.enrollments e
      join public.courses c on c.id = e.course_id
      where e.user_id = p_user_id
    ), '[]'::jsonb),
    'attempts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'quiz_title', q.title,
          'course_title', coalesce(c.title, '—'),
          'score', a.score,
          'total_questions', a.total_questions,
          'completed_at', a.completed_at
        )
        order by a.completed_at desc
      )
      from (
        select *
        from public.quiz_attempts
        where user_id = p_user_id
        order by completed_at desc
        limit 20
      ) a
      join public.quizzes q on q.id = a.quiz_id
      left join public.lessons l on l.id = q.lesson_id
      left join public.modules m on m.id = l.module_id
      left join public.courses c on c.id = m.course_id
    ), '[]'::jsonb),
    'completed_lessons', (
      select count(*)::int
      from public.lesson_progress
      where user_id = p_user_id and completed
    ),
    'tracked_lessons', (
      select count(*)::int
      from public.lesson_progress
      where user_id = p_user_id
    )
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------

revoke execute on function public.is_active_user() from public, anon;
revoke execute on function public.admin_set_student_status(uuid, text, text) from public, anon;
revoke execute on function public.admin_update_student(uuid, text, text, int2) from public, anon;
revoke execute on function public.admin_reset_student_session(uuid) from public, anon;
revoke execute on function public.admin_overview() from public, anon;
revoke execute on function public.admin_student_detail(uuid) from public, anon;

grant execute on function public.is_active_user() to authenticated;
grant execute on function public.admin_set_student_status(uuid, text, text) to authenticated;
grant execute on function public.admin_update_student(uuid, text, text, int2) to authenticated;
grant execute on function public.admin_reset_student_session(uuid) to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_student_detail(uuid) to authenticated;
