-- Evaluate auth.uid() once per statement instead of once per candidate row.

alter policy "profiles_select_own_or_admin"
on public.profiles
using (
  id = (select auth.uid())
  or public.is_admin()
);

alter policy "enrollments_select_own_or_admin"
on public.enrollments
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

alter policy "attempts_select_own_or_admin"
on public.quiz_attempts
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

alter policy "progress_select_own_or_admin"
on public.lesson_progress
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

alter policy "progress_write_own"
on public.lesson_progress
with check (
  user_id = (select auth.uid())
  and public.has_lesson_access(lesson_id)
);

alter policy "progress_update_own"
on public.lesson_progress
using (
  user_id = (select auth.uid())
)
with check (
  user_id = (select auth.uid())
  and public.has_lesson_access(lesson_id)
);

alter policy "lesson_grants_select_own_or_admin"
on public.lesson_grants
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

alter policy "grade_grants_select_own_or_admin"
on public.grade_grants
using (
  user_id = (select auth.uid())
  or public.is_admin()
);

alter policy "course_blocks_select_own_or_admin"
on public.course_blocks
using (
  user_id = (select auth.uid())
  or public.is_admin()
);
