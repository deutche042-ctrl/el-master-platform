-- ============================================================================
-- 004 — Hardening after the four-agent audit
--
-- * code scope constraint no longer lets a NULL target through
-- * availability counts exclude expired codes; overview exposes used/disabled
-- * an explicit admin revocation overrides grade/term grants
-- * pending accounts get their own redemption error
-- * lesson "can_open" respects account status
-- * leaderboard keeps the best attempt per quiz and is no longer public
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Scope constraint: explicit targets, no NULL pass-through
-- ---------------------------------------------------------------------------

do $$
begin
  alter table public.enrollment_codes
    drop constraint if exists enrollment_codes_scope_check;
  alter table public.enrollment_codes
    add constraint enrollment_codes_scope_check
    check (
      case scope
        when 'lesson' then lesson_id is not null
        when 'course' then course_id is not null
        when 'term' then
          grade_level is not null
          and term is not null
          and grade_level in (1, 2, 3)
          and term in (1, 2)
        when 'grade' then
          grade_level is not null
          and grade_level in (1, 2, 3)
          and term is null
        else false
      end
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Access: a revoked enrollment beats a grade/term grant
-- ---------------------------------------------------------------------------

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
        or exists (
          select 1 from public.grade_grants g
          where g.user_id = auth.uid()
            and g.grade_level = c.grade_level
            and (g.term = 0 or g.term = c.term)
            and not exists (
              select 1 from public.enrollments rev
              where rev.user_id = auth.uid()
                and rev.course_id = c.id
                and rev.status = 'revoked'
            )
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Outline: never mark a lesson open for a pending/suspended account
-- ---------------------------------------------------------------------------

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
begin
  if not exists (
    select 1 from public.courses
    where id = p_course_id and (is_published or public.is_admin())
  ) then
    return null;
  end if;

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

  return jsonb_build_object('modules', v_modules, 'stats', v_stats);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Redemption: pending gets its own error, only published courses enrolled
-- ---------------------------------------------------------------------------

create or replace function public.redeem_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
  v_code public.enrollment_codes;
  v_enrollment public.enrollments;
  v_existing boolean := false;
begin
  if v_uid is null then
    return jsonb_build_object('success', false, 'error', 'unauthenticated');
  end if;

  select status into v_status from public.profiles where id = v_uid;
  if v_status is distinct from 'active' then
    return jsonb_build_object(
      'success', false,
      'error', case when v_status = 'pending' then 'pending' else 'suspended' end
    );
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

  if not v_code.is_active then
    return jsonb_build_object('success', false, 'error', 'disabled');
  end if;

  if v_code.expires_at is not null and v_code.expires_at < now() then
    return jsonb_build_object('success', false, 'error', 'expired');
  end if;

  if v_code.scope = 'lesson' then
    insert into public.lesson_grants (user_id, lesson_id, source_code_id)
    values (v_uid, v_code.lesson_id, v_code.id)
    on conflict (user_id, lesson_id) do nothing;

    if not found then
      return jsonb_build_object(
        'success', false,
        'error', 'already_enrolled',
        'scope', 'lesson',
        'lesson_id', v_code.lesson_id
      );
    end if;

    update public.enrollment_codes
    set is_used = true, used_by = v_uid, used_at = now()
    where id = v_code.id;

    return jsonb_build_object(
      'success', true,
      'scope', 'lesson',
      'lesson_id', v_code.lesson_id,
      'course_id', (
        select m.course_id
        from public.lessons l
        join public.modules m on m.id = l.module_id
        where l.id = v_code.lesson_id
      )
    );
  end if;

  if v_code.scope in ('grade', 'term') then
    insert into public.grade_grants (user_id, grade_level, term, source_code_id)
    values (
      v_uid,
      v_code.grade_level,
      case when v_code.scope = 'term' then v_code.term else 0 end,
      v_code.id
    )
    on conflict (user_id, grade_level, term) do nothing;

    if not found then
      return jsonb_build_object(
        'success', false,
        'error', 'already_enrolled',
        'scope', v_code.scope,
        'grade_level', v_code.grade_level
      );
    end if;

    -- Materialise the unlocked courses so "my courses" reflects the grant now.
    insert into public.enrollments (user_id, course_id, source, status)
    select v_uid, c.id, 'code', 'active'
    from public.courses c
    where c.grade_level = v_code.grade_level
      and c.is_published
      and (v_code.scope = 'grade' or c.term = v_code.term)
    on conflict (user_id, course_id) do update
    set status = 'active',
        source = 'code',
        enrolled_at = now(),
        expires_at = null;

    update public.enrollment_codes
    set is_used = true, used_by = v_uid, used_at = now()
    where id = v_code.id;

    return jsonb_build_object(
      'success', true,
      'scope', v_code.scope,
      'grade_level', v_code.grade_level,
      'term', v_code.term
    );
  end if;

  select * into v_enrollment
  from public.enrollments
  where user_id = v_uid and course_id = v_code.course_id;

  v_existing := found;

  if v_existing
     and v_enrollment.status = 'active'
     and (v_enrollment.expires_at is null or v_enrollment.expires_at > now())
  then
    return jsonb_build_object(
      'success', false,
      'error', 'already_enrolled',
      'scope', 'course',
      'course_id', v_code.course_id
    );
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

  return jsonb_build_object(
    'success', true,
    'scope', 'course',
    'course_id', v_code.course_id
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Admin overview: honest availability and explicit code counters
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
    'students_pending', (select count(*) from public.profiles where role = 'student' and status = 'pending'),
    'students_active', (select count(*) from public.profiles where role = 'student' and status = 'active'),
    'students_suspended', (select count(*) from public.profiles where role = 'student' and status = 'suspended'),
    'enrollments_active', (
      select count(*) from public.enrollments
      where status = 'active' and (expires_at is null or expires_at > now())
    ),
    'enrollments_revoked', (select count(*) from public.enrollments where status = 'revoked'),
    'codes_total', (select count(*) from public.enrollment_codes),
    'codes_available', (
      select count(*) from public.enrollment_codes
      where not is_used
        and is_active
        and (expires_at is null or expires_at > now())
    ),
    'codes_used', (select count(*) from public.enrollment_codes where is_used),
    'codes_disabled', (
      select count(*) from public.enrollment_codes
      where not is_used and not is_active
    ),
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
-- 6. Admin student detail: students only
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
  if v_profile.role <> 'student' then
    raise exception 'invalid_target';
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
    ),
    'lesson_grants_count', (
      select count(*)::int
      from public.lesson_grants
      where user_id = p_user_id
    ),
    'grade_grants', coalesce((
      select jsonb_agg(
        jsonb_build_object('grade_level', g.grade_level, 'term', g.term)
        order by g.grade_level, g.term
      )
      from public.grade_grants g
      where g.user_id = p_user_id
    ), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Leaderboard: best attempt per quiz, authenticated only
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
    and (p_grade is null or p.grade_level = p_grade)
  group by p.id, p.full_name, p.grade_level
  order by points desc, average_score desc
  limit 25;
$$;

revoke execute on function public.get_leaderboard(int) from anon, public;
grant execute on function public.get_leaderboard(int) to authenticated;

-- ---------------------------------------------------------------------------
-- 8. Modules metadata: only active accounts
-- ---------------------------------------------------------------------------

drop policy if exists "modules_select_for_published_course" on public.modules;
create policy "modules_select_for_published_course" on public.modules
  for select to authenticated
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1 from public.courses c
        where c.id = modules.course_id and c.is_published
      )
    )
  );

-- ---------------------------------------------------------------------------
-- 9. Password reset matches the UI rule (8 characters)
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_student_password(
  p_user_id uuid,
  p_password text
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  if p_password is null or char_length(p_password) < 8 then
    raise exception 'weak_password';
  end if;
  if not exists (
    select 1 from public.profiles where id = p_user_id and role = 'student'
  ) then
    raise exception 'invalid_target';
  end if;

  update auth.users
  set
    encrypted_password = crypt(p_password, gen_salt('bf')),
    updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'student_not_found';
  end if;

  update public.profiles
  set active_session_id = 'revoked'
  where id = p_user_id;
end;
$$;
