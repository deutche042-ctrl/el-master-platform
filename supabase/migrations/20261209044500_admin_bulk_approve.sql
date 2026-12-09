-- Bulk approval must be server-side and only touch accounts still pending,
-- so a stale admin screen cannot reactivate a suspended account.

create or replace function public.admin_approve_pending_students()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_approved int;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  with changed as (
    update public.profiles
    set
      status = 'active',
      suspended_at = null,
      suspended_reason = null,
      active_session_id = null
    where role = 'student'
      and status = 'pending'
    returning id
  )
  select count(*)::int into v_approved from changed;

  return v_approved;
end;
$$;

revoke execute on function public.admin_approve_pending_students() from public, anon;
grant execute on function public.admin_approve_pending_students() to authenticated;
