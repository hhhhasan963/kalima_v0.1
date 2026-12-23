-- تصنيف الإشعارات + صندوق الطالب + كتم التصنيفات. يُشغَّل بعد push.sql و push-v2.sql، مرة واحدة.
-- التصنيفات: announce (إعلان) · reminder (تذكير) · lessons (دروس جديدة) · cheer (تشجيع) · urgent (عاجل، لا يُكتم)

alter table public.push_log add column if not exists category text not null default 'announce';
alter table public.push_log drop constraint if exists push_log_category_check;
alter table public.push_log add constraint push_log_category_check check (category in ('announce','reminder','lessons','cheer','urgent'));

-- ما كتمه الطالب (الوصول عبر الدوال فقط)
create table if not exists public.push_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  muted text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.push_prefs enable row level security;

-- ما قرأه الطالب
create table if not exists public.push_reads (
  user_id uuid not null references auth.users(id) on delete cascade,
  log_id uuid not null references public.push_log(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (user_id, log_id)
);
alter table public.push_reads enable row level security;

-- العدّاد عند المعلم: يستثني من كتم التصنيف (عدا العاجل)
drop function if exists public.teacher_push_stats(uuid[]);
create or replace function public.teacher_push_stats(p_user_ids uuid[] default null, p_category text default null)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare r jsonb;
begin
  perform public.assert_teacher();
  select jsonb_build_object(
    'devices', count(t.token),
    'users', count(distinct t.user_id),
    'students', (select count(*) from auth.users u
                  where not exists (select 1 from public.teachers x where x.user_id = u.id)
                    and (p_user_ids is null or u.id = any(p_user_ids))))
    into r
    from public.push_tokens t
   where not exists (select 1 from public.teachers x where x.user_id = t.user_id)
     and (p_user_ids is null or t.user_id = any(p_user_ids))
     and (p_category is null or p_category = 'urgent'
          or not exists (select 1 from public.push_prefs m where m.user_id = t.user_id and p_category = any(m.muted)));
  return r;
end;
$function$;

create or replace function public.teacher_push_log(p_limit int default 50)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc)
      from (select id, created_at, title, body, category, status, scheduled_for, sent_at, sent, total,
                   coalesce(cardinality(user_ids), 0) as picked
              from public.push_log order by created_at desc limit least(greatest(p_limit, 1), 200)) x), '[]'::jsonb);
end;
$function$;

-- ===== صندوق الطالب =====
-- إشعارات «جميع الطلاب» أو المحددة له، المُرسَلة فعلاً، بعد تاريخ إنشاء حسابه، دون التصنيفات التي كتمها (العاجل لا يُكتم)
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
           exists (select 1 from public.push_reads r where r.user_id = v_uid and r.log_id = l.id) as is_read
      from public.push_log l
     where l.status = 'sent'
       and (l.user_ids is null or v_uid = any(l.user_ids))
       and coalesce(l.sent_at, l.created_at) >= v_since
       and (l.category = 'urgent' or not (l.category = any(v_muted)))
     order by 4 desc
     limit least(greatest(p_limit, 1), 100))
  select jsonb_build_object(
           'items', coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'body', body, 'category', category, 'at', at, 'read', is_read) order by at desc), '[]'::jsonb),
           'unread', count(*) filter (where not is_read))
    into r from base;
  return r;
end;
$function$;

-- p_ids = null ← تعليم كل الظاهر في صندوقه كمقروء
create or replace function public.mark_notifications_read(p_ids uuid[] default null)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_muted text[]; v_since timestamptz;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  select coalesce(muted, '{}') into v_muted from public.push_prefs where user_id = v_uid;
  v_muted := coalesce(v_muted, '{}');
  select created_at into v_since from auth.users where id = v_uid;
  insert into public.push_reads (user_id, log_id)
  select v_uid, l.id from public.push_log l
   where l.status = 'sent'
     and (l.user_ids is null or v_uid = any(l.user_ids))
     and coalesce(l.sent_at, l.created_at) >= v_since
     and (l.category = 'urgent' or not (l.category = any(v_muted)))
     and (p_ids is null or l.id = any(p_ids))
  on conflict do nothing;
end;
$function$;

create or replace function public.get_push_muted()
 returns text[]
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  return coalesce((select muted from public.push_prefs where user_id = auth.uid()), '{}');
end;
$function$;

create or replace function public.set_push_muted(p_muted text[])
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v text[];
begin
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  -- العاجل لا يُكتم، وأي قيمة غير معروفة تُهمل
  select coalesce(array_agg(distinct c), '{}') into v
    from unnest(coalesce(p_muted, '{}')) c where c in ('announce','reminder','lessons','cheer');
  insert into public.push_prefs (user_id, muted) values (auth.uid(), v)
  on conflict (user_id) do update set muted = excluded.muted, updated_at = now();
end;
$function$;

revoke all on function public.teacher_push_stats(uuid[], text) from public, anon;
revoke all on function public.my_notifications(int) from public, anon;
revoke all on function public.mark_notifications_read(uuid[]) from public, anon;
revoke all on function public.get_push_muted() from public, anon;
revoke all on function public.set_push_muted(text[]) from public, anon;
grant execute on function public.teacher_push_stats(uuid[], text) to authenticated;
grant execute on function public.my_notifications(int) to authenticated;
grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
grant execute on function public.get_push_muted() to authenticated;
grant execute on function public.set_push_muted(text[]) to authenticated;
