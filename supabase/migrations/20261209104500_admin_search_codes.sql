-- Server-side activation-code search keeps admin pagination stable and
-- supports Arabic names, course/lesson titles, and code batches.

create or replace function public.admin_search_codes(
  p_search text default null,
  p_scope text default null,
  p_status text default null,
  p_page int default 1,
  p_page_size int default 50
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_page int := greatest(1, coalesce(p_page, 1));
  v_size int := greatest(1, least(100, coalesce(p_page_size, 50)));
  v_total int;
  v_items jsonb;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;

  with filtered as (
    select
      c.*,
      co.title as course_title,
      l.title as lesson_title,
      p.full_name as used_by_name
    from public.enrollment_codes c
    left join public.courses co on co.id = c.course_id
    left join public.lessons l on l.id = c.lesson_id
    left join public.profiles p on p.id = c.used_by
    where (p_scope is null or p_scope in ('all', '') or c.scope = p_scope)
      and (
        p_status is null or p_status in ('all', '')
        or (p_status = 'used' and c.is_used)
        or (p_status = 'disabled' and not c.is_used and not c.is_active)
        or (
          p_status = 'available'
          and not c.is_used
          and c.is_active
          and (c.expires_at is null or c.expires_at > now())
        )
        or (
          p_status = 'expired'
          and not c.is_used
          and c.is_active
          and c.expires_at <= now()
        )
      )
      and (
        p_search is null
        or trim(p_search) = ''
        or c.code ilike '%' || trim(p_search) || '%'
        or c.batch_name ilike '%' || trim(p_search) || '%'
        or co.title ilike '%' || trim(p_search) || '%'
        or l.title ilike '%' || trim(p_search) || '%'
        or p.full_name ilike '%' || trim(p_search) || '%'
      )
  )
  select count(*)::int into v_total from filtered;

  select coalesce(jsonb_agg(to_jsonb(page_row) order by created_at desc, id desc), '[]'::jsonb)
  into v_items
  from (
    select *
    from filtered
    order by created_at desc, id desc
    limit v_size
    offset (v_page - 1) * v_size
  ) page_row;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'pageSize', v_size
  );
end;
$$;

revoke execute on function public.admin_search_codes(text, text, text, int, int)
  from public, anon;
grant execute on function public.admin_search_codes(text, text, text, int, int)
  to authenticated;
