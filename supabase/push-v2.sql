-- سجل الإشعارات + الجدولة + عدّاد الأجهزة. يُشغَّل بعد push.sql، مرة واحدة في SQL Editor.

create table if not exists public.push_log (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  title text not null,
  body text not null,
  user_ids uuid[],                      -- null = جميع الطلاب
  status text not null default 'sending' check (status in ('scheduled','sending','sent','failed','cancelled')),
  scheduled_for timestamptz,
  sent_at timestamptz,
  sent int,
  total int
);
create index if not exists push_log_due on public.push_log (scheduled_for) where status = 'scheduled';
alter table public.push_log enable row level security;   -- بلا سياسات: الوصول عبر الدوال والدالة send-push فقط

-- عدّاد: كم جهازاً سيصله الإشعار؟ (p_user_ids = null ← كل الطلاب). الأجهزة المسجّلة لحسابات المعلمين لا تُحسب.
create or replace function public.teacher_push_stats(p_user_ids uuid[] default null)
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
     and (p_user_ids is null or t.user_id = any(p_user_ids));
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
      from (select id, created_at, title, body, status, scheduled_for, sent_at, sent, total,
                   coalesce(cardinality(user_ids), 0) as picked
              from public.push_log order by created_at desc limit least(greatest(p_limit, 1), 200)) x), '[]'::jsonb);
end;
$function$;

-- تأخذ الإشعارات المستحقة وتعلّمها «قيد الإرسال» (تستدعيها الدالة send-push بمفتاح الخدمة فقط)
create or replace function public.claim_due_push()
 returns setof public.push_log
 language sql
 security definer
 set search_path to ''
as $function$
  update public.push_log set status = 'sending'
   where id in (select id from public.push_log
                 where status = 'scheduled' and scheduled_for <= now()
                 order by scheduled_for limit 20 for update skip locked)
  returning *;
$function$;

revoke all on function public.teacher_push_stats(uuid[]) from public, anon;
revoke all on function public.teacher_push_log(int) from public, anon;
revoke all on function public.claim_due_push() from public, anon, authenticated;
grant execute on function public.teacher_push_stats(uuid[]) to authenticated;
grant execute on function public.teacher_push_log(int) to authenticated;
grant execute on function public.claim_due_push() to service_role;

-- ===== التشغيل التلقائي للإشعارات المجدولة (كل دقيقة) =====
-- 1) فعّل الإضافتين من Database ← Extensions: pg_cron و pg_net
-- 2) اختر كلمة سرّ طويلة، وضعها هنا وفي أسرار الدالة:  supabase secrets set CRON_SECRET=<نفس الكلمة>
-- 3) استبدل <PROJECT_REF> و<ANON_KEY> و<CRON_SECRET> ثم شغّل الجزء التالي (اتركه معلّقاً حتى تجهز):
--
-- select cron.schedule('kalima-send-scheduled-push', '* * * * *', $$
--   select net.http_post(
--     url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-push',
--     headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer <ANON_KEY>','x-cron-secret','<CRON_SECRET>'),
--     body := '{"action":"dispatch"}'::jsonb);
-- $$);
