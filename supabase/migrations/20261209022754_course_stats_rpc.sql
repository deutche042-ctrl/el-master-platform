-- Replace the security-definer view with an explicit aggregate RPC.

drop view if exists public.course_stats;

create or replace function public.get_course_stats()
returns table (
  course_id uuid,
  total_lessons int,
  total_minutes int,
  total_quizzes int
)
language sql
stable
security definer
set search_path = public
as $$
  select
    c.id as course_id,
    count(distinct l.id)::int as total_lessons,
    coalesce(sum(l.duration_minutes), 0)::int as total_minutes,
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
$$;

revoke execute on function public.get_course_stats() from public, anon;
grant execute on function public.get_course_stats() to anon, authenticated;
