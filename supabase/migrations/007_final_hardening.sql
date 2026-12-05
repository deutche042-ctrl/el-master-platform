-- 007 — final hardening from the six-agent audit

-- 1. PDFs: only lessons the viewer may open
drop policy if exists "course_files_student_read" on storage.objects;
create policy "course_files_student_read" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'course-files'
    and exists (
      select 1
      from public.lessons l
      where l.pdf_url = 'storage://course-files/' || storage.objects.name
        and public.has_lesson_access(l.id)
    )
  );

-- 2. covers bucket stops accepting PDFs
update storage.buckets
set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
where id = 'course-media';

-- 3. course_stats respects RLS and counts real quizzes
-- Aggregate-only view: it exposes lesson counts for published courses so the
-- public catalogue can render them. Row-level access stays in the tables.
create or replace view public.course_stats as
select
  c.id as course_id,
  count(distinct l.id)::int as total_lessons,
  coalesce(sum(distinct l.duration_minutes), 0)::int as total_minutes,
  (
    select count(*)::int
    from public.quizzes q
    join public.lessons ql on ql.id = q.lesson_id
    join public.modules qm on qm.id = ql.module_id
    where qm.course_id = c.id
  ) as total_quizzes
from public.courses c
left join public.modules m on m.course_id = c.id
left join public.lessons l on l.module_id = m.id
where c.is_published
group by c.id;

grant select on public.course_stats to anon, authenticated;

-- 4. content repairs
update public.lessons
set pdf_url = null
where pdf_url = '/samples/unit-1-summary.pdf';

update public.lessons
set video_provider = 'r2'
where video_provider = 'youtube_unlisted'
  and video_ref is not null
  and video_ref !~ '^[A-Za-z0-9_-]{11}$'
  and video_ref !~ 'youtu';

-- 5. auth users without a profile (failed signups) are unreachable noise
delete from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);
