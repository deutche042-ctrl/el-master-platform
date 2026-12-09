-- Keep public catalogue access explicit while removing unnecessary anon
-- execution from internal authorization helpers.

drop policy if exists "courses_select_published" on public.courses;

create policy "courses_select_published_anon"
on public.courses
for select
to anon
using (is_published);

create policy "courses_select_published_authenticated"
on public.courses
for select
to authenticated
using (is_published or public.is_admin());

revoke execute on function public.has_lesson_access(uuid) from public, anon;
grant execute on function public.has_lesson_access(uuid) to authenticated;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter function public._answer_index(jsonb, uuid)
  set search_path = public;
