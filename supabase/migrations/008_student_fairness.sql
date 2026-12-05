-- 008 — student fairness: shared phones, block visibility, content gaps

-- 1. Siblings may share a contact phone. Login stays email-based, so the
--    unique phone was blocking families without adding security.
alter table public.profiles drop constraint if exists profiles_phone_key;
create index if not exists profiles_phone_idx on public.profiles (phone);

-- 2. Course outline exposes why a course is locked (admin block vs no access).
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

-- 3. Admin content readiness counters.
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
    )
  );
end;
$$;

revoke execute on function public.admin_content_gaps() from public, anon;
grant execute on function public.admin_content_gaps() to authenticated;

-- 4. Remove promises the current content cannot keep.
update public.courses
set
  title = 'المراجعة النهائية الشاملة — تالتة ثانوي',
  description = 'مراجعة مكثفة ليلة الامتحان: أهم القواعد والكلمات وأسئلة المقال المتوقعة، مع شرح طريقة الإجابة.'
where id = '420dc017-4661-59cd-be84-344da1cfc552';

update public.courses
set
  title = 'تأسيس ومراجعة تالتة ثانوي',
  description = 'مسار مركّز لتالتة ثانوي: شرح الوحدات، ورش الكتابة والقطع، والمراجعة النهائية.'
where id = '4ff6c0c7-1313-59be-983e-64064899b863';
