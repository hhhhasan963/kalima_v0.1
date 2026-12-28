-- حذف الطالب لإشعار من صندوقه (لا يحذف شيئاً من سجل المعلم ولا من صناديق الآخرين). بعد push-v3.sql.
alter table public.push_reads add column if not exists hidden boolean not null default false;

create or replace function public.my_notifications(p_limit int default 50)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_muted text[]; v_since timestamptz; r jsonb;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if exists (select 1 from public.teachers where user_id = v_uid) then
    return jsonb_build_object('items', '[]'::jsonb, 'unread', 0);
  end if;
  select coalesce(muted, '{}') into v_muted from public.push_prefs where user_id = v_uid;
  v_muted := coalesce(v_muted, '{}');
  select created_at into v_since from auth.users where id = v_uid;
  with base as (
    select l.id, l.title, l.body, l.category, coalesce(l.sent_at, l.created_at) as at,
           (r.log_id is not null) as is_read
      from public.push_log l
      left join public.push_reads r on r.user_id = v_uid and r.log_id = l.id
     where l.status = 'sent'
       and coalesce(r.hidden, false) = false
       and (l.user_ids is null or v_uid = any(l.user_ids))
       and coalesce(l.sent_at, l.created_at) >= v_since
       and (l.category = 'urgent' or not (l.category = any(v_muted)))
     order by 5 desc
     limit least(greatest(p_limit, 1), 100))
  select jsonb_build_object(
           'items', coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'category', category, 'at', at, 'read', is_read) order by at desc), '[]'::jsonb),
           'unread', count(*) filter (where not is_read))
    into r from base;
  return r;
end;
$function$;

-- حذف إشعارات من صندوق الطالب (يُعلَّم محذوفاً ومقروءاً)
create or replace function public.delete_my_notifications(p_ids uuid[])
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  insert into public.push_reads (user_id, log_id, hidden)
  select auth.uid(), l.id, true from public.push_log l where l.id = any(coalesce(p_ids, '{}'))
  on conflict (user_id, log_id) do update set hidden = true;
end;
$function$;

revoke all on function public.delete_my_notifications(uuid[]) from public, anon;
grant execute on function public.delete_my_notifications(uuid[]) to authenticated;
