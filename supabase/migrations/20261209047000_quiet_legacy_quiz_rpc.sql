-- Keep the retired RPC fail-closed while marking its inputs as intentionally
-- consumed so schema linting stays clean.

create or replace function public.submit_quiz_attempt(
  p_quiz_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  perform p_quiz_id;
  perform p_answers;
  raise exception 'quiz_session_required';
end;
$$;

revoke execute on function public.submit_quiz_attempt(uuid, jsonb) from public, anon;
grant execute on function public.submit_quiz_attempt(uuid, jsonb) to authenticated;
