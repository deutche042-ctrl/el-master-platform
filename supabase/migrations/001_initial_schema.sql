-- ============================================================================
-- Elmestar — initial schema
-- Run in Supabase SQL Editor, or: supabase db push
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) >= 3),
  phone text not null unique check (phone ~ '^[0-9]{10,15}$'),
  grade_level int2 not null check (grade_level in (1, 2, 3)),
  role text not null default 'student' check (role in ('student', 'admin')),
  active_session_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  grade_level int2 not null check (grade_level in (1, 2, 3)),
  course_type text not null default 'unit'
    check (course_type in ('foundation', 'unit', 'workshop', 'final_revision', 'annual')),
  thumbnail_url text,
  is_free boolean not null default false,
  is_published boolean not null default true,
  price_display int4 check (price_display is null or price_display >= 0),
  sort_order int4 not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses (id) on delete cascade,
  title text not null,
  sort_order int4 not null default 0
);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules (id) on delete cascade,
  title text not null,
  lesson_type text not null default 'explanation'
    check (lesson_type in ('explanation', 'homework_solution', 'pdf', 'quiz')),
  video_provider text not null default 'r2'
    check (video_provider in ('youtube_unlisted', 'r2', 'bunny')),
  video_ref text,
  pdf_url text,
  duration_minutes int4 not null default 0 check (duration_minutes >= 0),
  is_free_preview boolean not null default false,
  sort_order int4 not null default 0
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  source text not null default 'code'
    check (source in ('code', 'manual_admin', 'free')),
  status text not null default 'active' check (status in ('active', 'revoked')),
  enrolled_at timestamptz not null default now(),
  expires_at timestamptz,
  unique (user_id, course_id)
);

create table if not exists public.enrollment_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  course_id uuid not null references public.courses (id) on delete cascade,
  batch_name text,
  is_used boolean not null default false,
  used_by uuid references public.profiles (id) on delete set null,
  used_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.enrollment_codes
  drop constraint if exists enrollment_codes_used_by_fkey;
alter table public.enrollment_codes
  add constraint enrollment_codes_used_by_fkey
  foreign key (used_by) references public.profiles (id) on delete set null;

create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null unique references public.lessons (id) on delete cascade,
  title text not null,
  time_limit_minutes int4 not null default 10 check (time_limit_minutes between 1 and 180),
  passing_score int4 not null default 60 check (passing_score between 0 and 100)
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  passage_text text,
  question_text text not null,
  options jsonb not null
    check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) = 4),
  correct_index int2 not null check (correct_index between 0 and 3),
  explanation text not null default '',
  sort_order int4 not null default 0
);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  score int4 not null default 0 check (score >= 0),
  total_questions int4 not null default 0 check (total_questions >= 0),
  answers jsonb not null default '{}'::jsonb,
  completed_at timestamptz not null default now()
);

create table if not exists public.lesson_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id uuid not null references public.lessons (id) on delete cascade,
  completed boolean not null default false,
  last_position_seconds int4 not null default 0 check (last_position_seconds >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index if not exists courses_grade_idx
  on public.courses (grade_level, is_published, sort_order);
create index if not exists modules_course_idx on public.modules (course_id, sort_order);
create index if not exists lessons_module_idx on public.lessons (module_id, sort_order);
create index if not exists enrollments_user_idx on public.enrollments (user_id, status);
create index if not exists enrollments_course_idx on public.enrollments (course_id);
create index if not exists codes_course_idx on public.enrollment_codes (course_id, is_used);
create index if not exists questions_quiz_idx on public.questions (quiz_id, sort_order);
create index if not exists attempts_user_idx
  on public.quiz_attempts (user_id, completed_at desc);
create index if not exists attempts_quiz_idx on public.quiz_attempts (quiz_id);
create index if not exists progress_user_idx on public.lesson_progress (user_id);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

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
      and (
        l.is_free_preview
        or public.has_course_access(c.id)
      )
  );
$$;

-- Internal: safely reads a 0..3 answer index from a JSON map.
create or replace function public._answer_index(p_answers jsonb, p_question uuid)
returns int
language sql
immutable
as $$
  select case
    when p_answers ? p_question::text
      and (p_answers ->> p_question::text) ~ '^[0-3]$'
    then (p_answers ->> p_question::text)::int
    else null
  end;
$$;

-- ---------------------------------------------------------------------------
-- Auth trigger: create profile from signup metadata
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_phone text := trim(coalesce(new.raw_user_meta_data ->> 'phone', ''));
  v_name text := trim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  v_grade int2 := coalesce((new.raw_user_meta_data ->> 'grade_level')::int2, 1);
begin
  if v_phone !~ '^[0-9]{10,15}$' then
    raise exception 'invalid_phone';
  end if;
  if char_length(v_name) < 3 then
    raise exception 'invalid_name';
  end if;
  insert into public.profiles (id, full_name, phone, grade_level, role)
  values (new.id, v_name, v_phone, greatest(1, least(3, v_grade)), 'student');
  return new;
exception
  when unique_violation then
    raise exception 'phone_already_registered';
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.lessons enable row level security;
alter table public.enrollments enable row level security;
alter table public.enrollment_codes enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.lesson_progress enable row level security;

-- profiles
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- courses
drop policy if exists "courses_select_published" on public.courses;
create policy "courses_select_published" on public.courses
  for select to anon, authenticated
  using (is_published or public.is_admin());

drop policy if exists "courses_admin_write" on public.courses;
create policy "courses_admin_write" on public.courses
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- modules
drop policy if exists "modules_select_for_published_course" on public.modules;
create policy "modules_select_for_published_course" on public.modules
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.courses c
      where c.id = modules.course_id and c.is_published
    )
  );

drop policy if exists "modules_admin_write" on public.modules;
create policy "modules_admin_write" on public.modules
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- lessons (metadata only; playback goes through get_lesson_details)
drop policy if exists "lessons_select_with_access" on public.lessons;
create policy "lessons_select_with_access" on public.lessons
  for select to authenticated
  using (
    public.is_admin()
    or exists (
      select 1
      from public.modules m
      join public.courses c on c.id = m.course_id
      where m.id = lessons.module_id
        and c.is_published
        and (
          lessons.is_free_preview
          or public.has_course_access(c.id)
        )
    )
  );

drop policy if exists "lessons_admin_write" on public.lessons;
create policy "lessons_admin_write" on public.lessons
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- enrollments
drop policy if exists "enrollments_select_own_or_admin" on public.enrollments;
create policy "enrollments_select_own_or_admin" on public.enrollments
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "enrollments_admin_all" on public.enrollments;
create policy "enrollments_admin_all" on public.enrollments
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- enrollment codes: never readable by students (redeemed via RPC)
drop policy if exists "codes_admin_all" on public.enrollment_codes;
create policy "codes_admin_all" on public.enrollment_codes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- quizzes / questions: admin only; students receive sanitized data via RPC
drop policy if exists "quizzes_admin_all" on public.quizzes;
create policy "quizzes_admin_all" on public.quizzes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "questions_admin_all" on public.questions;
create policy "questions_admin_all" on public.questions
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- quiz attempts
drop policy if exists "attempts_select_own_or_admin" on public.quiz_attempts;
create policy "attempts_select_own_or_admin" on public.quiz_attempts
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "attempts_admin_all" on public.quiz_attempts;
create policy "attempts_admin_all" on public.quiz_attempts
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- lesson progress
drop policy if exists "progress_select_own_or_admin" on public.lesson_progress;
create policy "progress_select_own_or_admin" on public.lesson_progress
  for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

drop policy if exists "progress_write_own" on public.lesson_progress;
create policy "progress_write_own" on public.lesson_progress
  for insert to authenticated
  with check (user_id = auth.uid() and public.has_lesson_access(lesson_id));

drop policy if exists "progress_update_own" on public.lesson_progress;
create policy "progress_update_own" on public.lesson_progress
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.has_lesson_access(lesson_id));

drop policy if exists "progress_admin_all" on public.lesson_progress;
create policy "progress_admin_all" on public.lesson_progress
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Public aggregate view: lesson counts per course
-- ---------------------------------------------------------------------------

create or replace view public.course_stats as
select
  c.id as course_id,
  count(l.id)::int as total_lessons,
  coalesce(sum(l.duration_minutes), 0)::int as total_minutes,
  count(l.id) filter (where l.lesson_type = 'quiz')::int as total_quizzes
from public.courses c
left join public.modules m on m.course_id = c.id
left join public.lessons l on l.module_id = m.id
where c.is_published
group by c.id;

grant select on public.course_stats to anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPC: update own profile (column-scoped, avoids privilege escalation)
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

-- ---------------------------------------------------------------------------
-- RPC: single-device session marker
-- ---------------------------------------------------------------------------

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
  update public.profiles
  set active_session_id = left(p_session_id, 128)
  where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: course outline (safe metadata for locked lessons)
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
-- RPC: full lesson payload (access-checked, answers stripped)
-- ---------------------------------------------------------------------------

create or replace function public.get_lesson_details(p_lesson_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_lesson public.lessons;
  v_module public.modules;
  v_course public.courses;
  v_quiz jsonb;
  v_progress jsonb;
begin
  if v_uid is null then
    return null;
  end if;

  if not public.has_lesson_access(p_lesson_id) and not public.is_admin() then
    return null;
  end if;

  select * into v_lesson from public.lessons where id = p_lesson_id;
  if not found then
    return null;
  end if;

  select * into v_module from public.modules where id = v_lesson.module_id;
  select * into v_course from public.courses where id = v_module.course_id;

  select jsonb_build_object(
    'id', q.id,
    'lesson_id', q.lesson_id,
    'title', q.title,
    'time_limit_minutes', q.time_limit_minutes,
    'passing_score', q.passing_score,
    'questions', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', qu.id,
            'quiz_id', qu.quiz_id,
            'passage_text', qu.passage_text,
            'question_text', qu.question_text,
            'options', qu.options,
            'sort_order', qu.sort_order
          )
          order by qu.sort_order
        )
        from public.questions qu
        where qu.quiz_id = q.id
      ),
      '[]'::jsonb
    )
  )
  into v_quiz
  from public.quizzes q
  where q.lesson_id = p_lesson_id;

  select to_jsonb(lp) into v_progress
  from public.lesson_progress lp
  where lp.user_id = v_uid and lp.lesson_id = p_lesson_id;

  return jsonb_build_object(
    'lesson', to_jsonb(v_lesson),
    'course', to_jsonb(v_course),
    'module_title', v_module.title,
    'quiz', coalesce(v_quiz, 'null'::jsonb),
    'progress', coalesce(v_progress, 'null'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: atomic activation-code redemption
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- RPC: progress is monotonic — completed/max position never go backwards
-- ---------------------------------------------------------------------------

create or replace function public.save_lesson_progress(
  p_lesson_id uuid,
  p_completed boolean,
  p_position int
)
returns public.lesson_progress
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.lesson_progress;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  if not public.has_lesson_access(p_lesson_id) and not public.is_admin() then
    raise exception 'no_access';
  end if;

  insert into public.lesson_progress (
    user_id, lesson_id, completed, last_position_seconds, updated_at
  )
  values (
    v_uid,
    p_lesson_id,
    coalesce(p_completed, false),
    greatest(0, coalesce(p_position, 0)),
    now()
  )
  on conflict (user_id, lesson_id) do update
  set
    completed = public.lesson_progress.completed or excluded.completed,
    last_position_seconds = greatest(
      public.lesson_progress.last_position_seconds,
      excluded.last_position_seconds
    ),
    updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: grade + store a quiz attempt (answers never trusted from client)
-- ---------------------------------------------------------------------------

create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_quiz public.quizzes;
  v_total int;
  v_score int;
  v_attempt public.quiz_attempts;
  v_review jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_quiz from public.quizzes where id = p_quiz_id;
  if not found then
    raise exception 'quiz_not_found';
  end if;

  if not public.has_lesson_access(v_quiz.lesson_id) and not public.is_admin() then
    raise exception 'no_access';
  end if;

  select count(*) into v_total
  from public.questions where quiz_id = p_quiz_id;

  select count(*) into v_score
  from public.questions q
  where q.quiz_id = p_quiz_id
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
  where q.quiz_id = p_quiz_id;

  insert into public.quiz_attempts (user_id, quiz_id, score, total_questions, answers)
  values (v_uid, p_quiz_id, v_score, v_total, coalesce(p_answers, '{}'::jsonb))
  returning * into v_attempt;

  return jsonb_build_object(
    'attempt', to_jsonb(v_attempt),
    'review', v_review
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: leaderboard (aggregated, no contact data exposed)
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
    and (p_grade is null or p.grade_level = p_grade)
  group by p.id, p.full_name, p.grade_level
  order by points desc, average_score desc
  limit 25;
$$;

-- ---------------------------------------------------------------------------
-- Function permissions
-- ---------------------------------------------------------------------------

revoke execute on function public.redeem_code(text) from public, anon;
revoke execute on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
revoke execute on function public.get_lesson_details(uuid) from public, anon;
revoke execute on function public.update_my_profile(text, text, int2) from public, anon;
revoke execute on function public.set_active_session(text) from public, anon;
revoke execute on function public.save_lesson_progress(uuid, boolean, int) from public, anon;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public._answer_index(jsonb, uuid) from public, anon, authenticated;

grant execute on function public.redeem_code(text) to authenticated;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;
grant execute on function public.get_lesson_details(uuid) to authenticated;
grant execute on function public.update_my_profile(text, text, int2) to authenticated;
grant execute on function public.set_active_session(text) to authenticated;
grant execute on function public.save_lesson_progress(uuid, boolean, int) to authenticated;
grant execute on function public.get_course_outline(uuid) to anon, authenticated;
grant execute on function public.get_leaderboard(int) to anon, authenticated;
grant execute on function public.has_course_access(uuid) to anon, authenticated;
grant execute on function public.has_lesson_access(uuid) to authenticated;
grant execute on function public.is_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: single-session guard listens to profile row updates
-- ---------------------------------------------------------------------------

do $$
begin
  alter publication supabase_realtime add table public.profiles;
exception
  when duplicate_object then null;
  when undefined_object then null;
end;
$$;

-- ---------------------------------------------------------------------------
-- First admin (run once, after registering through the UI):
--
--   update public.profiles
--   set role = 'admin'
--   where phone = '01XXXXXXXXX';
-- ---------------------------------------------------------------------------
