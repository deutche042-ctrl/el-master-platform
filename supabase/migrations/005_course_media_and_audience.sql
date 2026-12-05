-- ============================================================================
-- 005 — Course media uploads, per-course audience and hard blocks
--
-- * a public `course-media` bucket for cover images and PDF summaries, with
--   admin-only writes
-- * per-course blocks that override free access, enrollments and grade grants
-- * an admin RPC that lists who has access to a course, their progress and
--   when they last touched it
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Storage bucket for course images and PDFs
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'course-media',
  'course-media',
  true,
  52428800,
  array['image/png', 'image/jpeg', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

drop policy if exists "course_media_admin_select" on storage.objects;
create policy "course_media_admin_select" on storage.objects
  for select to authenticated
  using (bucket_id = 'course-media' and public.is_admin());

drop policy if exists "course_media_admin_insert" on storage.objects;
create policy "course_media_admin_insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'course-media' and public.is_admin());

drop policy if exists "course_media_admin_update" on storage.objects;
create policy "course_media_admin_update" on storage.objects
  for update to authenticated
  using (bucket_id = 'course-media' and public.is_admin())
  with check (bucket_id = 'course-media' and public.is_admin());

drop policy if exists "course_media_admin_delete" on storage.objects;
create policy "course_media_admin_delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'course-media' and public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. Per-course blocks
-- ---------------------------------------------------------------------------

create table if not exists public.course_blocks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  reason text,
  blocked_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

alter table public.course_blocks enable row level security;

drop policy if exists "course_blocks_select_own_or_admin" on public.course_blocks;
create policy "course_blocks_select_own_or_admin" on public.course_blocks
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "course_blocks_admin_all" on public.course_blocks;
create policy "course_blocks_admin_all" on public.course_blocks
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select on public.course_blocks to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Access checks honour blocks first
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
      and not exists (
        select 1 from public.course_blocks b
        where b.user_id = auth.uid() and b.course_id = c.id
      )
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
      and not exists (
        select 1 from public.course_blocks b
        where b.user_id = auth.uid() and b.course_id = c.id
      )
      and (
        l.is_free_preview
        or public.has_course_access(c.id)
        or exists (
          select 1 from public.lesson_grants lg
          where lg.user_id = auth.uid() and lg.lesson_id = l.id
        )
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- 4. Admin: block / unblock a student on one course
-- ---------------------------------------------------------------------------

create or replace function public.admin_set_course_block(
  p_user_id uuid,
  p_course_id uuid,
  p_blocked boolean,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  if not exists (
    select 1 from public.profiles where id = p_user_id and role = 'student'
  ) then
    raise exception 'invalid_target';
  end if;
  if not exists (select 1 from public.courses where id = p_course_id) then
    raise exception 'course_not_found';
  end if;

  if p_blocked then
    insert into public.course_blocks (user_id, course_id, reason)
    values (p_user_id, p_course_id, nullif(trim(coalesce(p_reason, '')), ''))
    on conflict (user_id, course_id) do update
    set reason = excluded.reason, blocked_at = now();
  else
    delete from public.course_blocks
    where user_id = p_user_id and course_id = p_course_id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Admin: who is in / around this course
-- ---------------------------------------------------------------------------

create or replace function public.admin_course_audience(p_course_id uuid)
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

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', t.id,
        'full_name', t.full_name,
        'phone', t.phone,
        'grade_level', t.grade_level,
        'status', t.status,
        'enrolled', t.enrolled,
        'blocked', t.blocked,
        'blocked_reason', t.block_reason,
        'completed_lessons', t.completed_lessons,
        'tracked_lessons', t.tracked_lessons,
        'last_activity', t.last_activity
      )
      order by t.last_activity desc nulls last, t.full_name
    ),
    '[]'::jsonb
  )
  into v_result
  from (
    select
      p.id,
      p.full_name,
      p.phone,
      p.grade_level,
      p.status,
      exists (
        select 1 from public.enrollments e
        where e.user_id = p.id
          and e.course_id = p_course_id
          and e.status = 'active'
          and (e.expires_at is null or e.expires_at > now())
      ) as enrolled,
      exists (
        select 1 from public.course_blocks b
        where b.user_id = p.id and b.course_id = p_course_id
      ) as blocked,
      (
        select b.reason from public.course_blocks b
        where b.user_id = p.id and b.course_id = p_course_id
      ) as block_reason,
      (
        select count(*)::int
        from public.lesson_progress lp
        join public.lessons l on l.id = lp.lesson_id
        join public.modules m on m.id = l.module_id
        where m.course_id = p_course_id
          and lp.user_id = p.id
          and lp.completed
      ) as completed_lessons,
      (
        select count(*)::int
        from public.lesson_progress lp
        join public.lessons l on l.id = lp.lesson_id
        join public.modules m on m.id = l.module_id
        where m.course_id = p_course_id
          and lp.user_id = p.id
      ) as tracked_lessons,
      (
        select max(lp.updated_at)
        from public.lesson_progress lp
        join public.lessons l on l.id = lp.lesson_id
        join public.modules m on m.id = l.module_id
        where m.course_id = p_course_id
          and lp.user_id = p.id
      ) as last_activity
    from public.profiles p
    where p.role = 'student'
      and (
        exists (
          select 1 from public.enrollments e
          where e.user_id = p.id and e.course_id = p_course_id
        )
        or exists (
          select 1 from public.course_blocks b
          where b.user_id = p.id and b.course_id = p_course_id
        )
        or exists (
          select 1
          from public.lesson_progress lp
          join public.lessons l on l.id = lp.lesson_id
          join public.modules m on m.id = l.module_id
          where m.course_id = p_course_id and lp.user_id = p.id
        )
      )
  ) t;

  return v_result;
end;
$$;

revoke execute on function public.admin_set_course_block(uuid, uuid, boolean, text)
  from public, anon;
grant execute on function public.admin_set_course_block(uuid, uuid, boolean, text)
  to authenticated;

revoke execute on function public.admin_course_audience(uuid) from public, anon;
grant execute on function public.admin_course_audience(uuid) to authenticated;
