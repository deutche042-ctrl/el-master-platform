-- Fallback error monitoring when an external Sentry DSN is not configured.

create table if not exists public.client_error_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.profiles (id) on delete set null,
  message text not null check (char_length(message) <= 2000),
  stack text check (stack is null or char_length(stack) <= 12000),
  path text not null default '/' check (char_length(path) <= 500),
  context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists client_error_events_created_idx
  on public.client_error_events (created_at desc);

alter table public.client_error_events enable row level security;

drop policy if exists "client_error_events_insert" on public.client_error_events;
create policy "client_error_events_insert" on public.client_error_events
  for insert to anon, authenticated
  with check (
    char_length(message) between 1 and 2000
    and char_length(path) <= 500
    and jsonb_typeof(context) = 'object'
  );

drop policy if exists "client_error_events_admin_select" on public.client_error_events;
create policy "client_error_events_admin_select" on public.client_error_events
  for select to authenticated
  using (public.is_admin());

grant insert on public.client_error_events to anon, authenticated;
grant select on public.client_error_events to authenticated;
