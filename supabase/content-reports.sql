-- «أبلغ عن خطأ»: بلاغات الطلاب عن أسئلة أو ترجمات، يراجعها المعلم. بعد app-versions-v2.sql، تُشغَّل مرة واحدة.
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete set null,
  lesson_id text not null references public.lessons(id) on delete cascade,
  lesson_rev bigint,                              -- رقم تعديل الدرس وقت البلاغ (لمعرفة هل تغيّر الدرس بعده)
  kind text not null check (kind in ('question', 'translation', 'text', 'other')),
  ref text,                                       -- gid السؤال أو رقم الجملة
  ctx text,                                       -- نص السؤال أو الجملة كما رآه الطالب
  note text,
  status text not null default 'open' check (status in ('open', 'done')),
  handled_at timestamptz,
  notified_at timestamptz                         -- متى نُبِّه المعلمون بهذا البلاغ (send-push: report_alert)
);
alter table public.content_reports add column if not exists notified_at timestamptz; -- لمن أنشأ الجدول قبل هذه الإضافة
create index if not exists content_reports_status on public.content_reports (status, created_at desc);
alter table public.content_reports enable row level security;   -- بلا سياسات: الوصول عبر الدوال فقط
revoke all on public.content_reports from anon, authenticated;

-- الطالب: بلاغ واحد (يُرجع معرّفه). الحد 10 في اليوم، والملاحظة 300 حرف
drop function if exists public.report_content(text, text, text, text, text);
create function public.report_content(p_lesson text, p_kind text, p_ref text, p_ctx text, p_note text)
 returns uuid
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_rev bigint; v_id uuid;
begin
  perform public.assert_app_version();
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if p_kind not in ('question', 'translation', 'text', 'other') then raise exception 'نوع البلاغ غير صالح'; end if;
  select rev into v_rev from public.lessons where id = p_lesson;
  if not found then raise exception 'الدرس غير موجود'; end if;
  if char_length(coalesce(p_note, '')) > 300 then raise exception 'الملاحظة أطول من 300 حرف'; end if;
  if (select count(*) from public.content_reports where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'limit';
  end if;
  insert into public.content_reports (user_id, lesson_id, lesson_rev, kind, ref, ctx, note)
  values (auth.uid(), p_lesson, v_rev, p_kind, left(p_ref, 60), left(p_ctx, 300), left(coalesce(p_note, ''), 300))
  returning id into v_id;
  return v_id;
end;
$function$;

-- المعلم: قائمة البلاغات (open | done)
create or replace function public.teacher_content_reports(p_status text default 'open')
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return coalesce((
    select jsonb_agg(to_jsonb(t) order by t."createdAt" desc)
      from (select r.id, r.created_at as "createdAt", r.lesson_id as "lessonId", l.label, r.kind, r.ref, r.ctx, r.note, r.status,
                   (r.lesson_rev is distinct from l.rev) as changed,   -- تغيّر الدرس بعد البلاغ
                   coalesce(nullif(p.state->>'name', ''), u.email) as who
              from public.content_reports r
              join public.lessons l on l.id = r.lesson_id
              left join auth.users u on u.id = r.user_id
              left join public.progress p on p.user_id = r.user_id
             where r.status = coalesce(p_status, 'open')
             order by r.created_at desc
             limit 200) t), '[]'::jsonb);
end;
$function$;

create or replace function public.teacher_report_count()
 returns int
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return (select count(*)::int from public.content_reports where status = 'open');
end;
$function$;

create or replace function public.teacher_set_report_status(p_id uuid, p_status text)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if p_status not in ('open', 'done') then raise exception 'حالة غير صالحة'; end if;
  update public.content_reports set status = p_status, handled_at = case when p_status = 'done' then now() else null end where id = p_id;
end;
$function$;

revoke all on function public.report_content(text, text, text, text, text) from public, anon;
revoke all on function public.teacher_content_reports(text) from public, anon;
revoke all on function public.teacher_report_count() from public, anon;
revoke all on function public.teacher_set_report_status(uuid, text) from public, anon;
grant execute on function public.report_content(text, text, text, text, text) to authenticated;
grant execute on function public.teacher_content_reports(text) to authenticated;
grant execute on function public.teacher_report_count() to authenticated;
grant execute on function public.teacher_set_report_status(uuid, text) to authenticated;
