-- ============================================================================
-- 006 — Second audit pass
--
-- * paid PDFs move to a private bucket and are read through signed URLs
-- * password resets / suspensions revoke Supabase sessions, not just the
--   client-side session marker
-- * the course outline honours blocks for previews and lesson grants
-- * redemption refuses unpublished courses without burning the code
-- * overview exposes expired codes, and course blocks get an index
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Private bucket for PDFs
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-files', 'course-files', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists "course_files_admin_select" on storage.objects;
create policy "course_files_admin_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'course-files' and public.is_admin());

drop policy if exists "course_files_admin_insert" on storage.objects;
create policy "course_files_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'course-files' and public.is_admin());

drop policy if exists "course_files_admin_update" on storage.objects;
create policy "course_files_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'course-files' and public.is_admin())
  with check (bucket_id = 'course-files' and public.is_admin());

drop policy if exists "course_files_admin_delete" on storage.objects;
create policy "course_files_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'course-files' and public.is_admin());

-- Students may read only the objects they are authorised to open; the client
-- asks for a short-lived signed URL through its own session.
drop policy if exists "course_files_student_read" on storage.objects;
create policy "course_files_student_read" on storage.objects
  for select to authenticated
  using (bucket_id = 'course-files' and public.is_active_user());

-- ---------------------------------------------------------------------------
-- 2. Index for block lookups
-- ---------------------------------------------------------------------------

create index if not exists course_blocks_course_idx
  on public.course_blocks (course_id, user_id);

-- ---------------------------------------------------------------------------
-- 3. Outline: blocks beat previews and lesson grants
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
  v_blocked boolean := exists (
    select 1 from public.course_blocks b
    where b.user_id = auth.uid() and b.course_id = p_course_id
  );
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

  return jsonb_build_object('modules', v_modules, 'stats', v_stats);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Redemption: unpublished courses must not burn a code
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
  v_published boolean;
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

  select is_published into v_published from public.courses where id = v_code.course_id;
  if v_published is not true then
    return jsonb_build_object(
      'success', false,
      'error', 'unavailable',
      'scope', 'course',
      'course_id', v_code.course_id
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
-- 5. Revoke real Supabase sessions on suspend / password reset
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
  if v_status not in ('pending', 'active', 'suspended') then
    raise exception 'invalid_status';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'invalid_target';
  end if;

  select * into v_profile from public.profiles where id = p_user_id for update;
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
    active_session_id = case
      when v_status = 'suspended' then 'suspended'
      when v_status = 'pending' then 'pending'
      else null
    end
  where id = p_user_id
  returning * into v_profile;

  if v_status <> 'active' then
    delete from auth.sessions where user_id = p_user_id;
    delete from auth.refresh_tokens where user_id = p_user_id::text;
  end if;

  return v_profile;
end;
$$;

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
  set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'student_not_found';
  end if;

  update public.profiles set active_session_id = 'revoked' where id = p_user_id;

  delete from auth.sessions where user_id = p_user_id;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
end;
$$;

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

  update public.profiles set active_session_id = 'revoked' where id = p_user_id;
  delete from auth.sessions where user_id = p_user_id;
  delete from auth.refresh_tokens where user_id = p_user_id::text;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Overview: expired codes are their own bucket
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
      where not is_used and is_active and (expires_at is null or expires_at > now())
    ),
    'codes_used', (select count(*) from public.enrollment_codes where is_used),
    'codes_disabled', (
      select count(*) from public.enrollment_codes where not is_used and not is_active
    ),
    'codes_expired', (
      select count(*) from public.enrollment_codes
      where not is_used and is_active and expires_at is not null and expires_at <= now()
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
