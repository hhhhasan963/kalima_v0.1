-- V0.57: حذف إصدار، حذف بلاغ، وحظر البلاغات. شغّله بعد content-reports.sql و app-versions-v2.sql (وأعده إن أعدت تشغيلهما)
create table if not exists public.report_blocks (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
-- سجل مستقل للحد اليومي، حتى لا يتصفّر العدّاد عند حذف البلاغ
create table if not exists public.report_log (user_id uuid not null references auth.users(id) on delete cascade, created_at timestamptz not null default now());
alter table public.report_blocks enable row level security;
alter table public.report_log enable row level security;

create or replace function public.report_content(p_lesson text, p_kind text, p_ref text, p_ctx text, p_note text)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v_rev bigint; v_id uuid;
begin
  perform public.assert_app_version();
  if auth.uid() is null then raise exception 'unauthorized'; end if;
  if exists (select 1 from public.report_blocks where user_id = auth.uid()) then raise exception 'report_blocked'; end if;
  if p_kind not in ('question','translation','text','other') then raise exception 'نوع البلاغ غير صالح'; end if;
  select rev into v_rev from public.lessons where id = p_lesson;
  if not found then raise exception 'الدرس غير موجود'; end if;
  if char_length(coalesce(p_note,'')) > 300 then raise exception 'الملاحظة أطول من 300 حرف'; end if;
  if (select count(*) from public.report_log where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then raise exception 'limit'; end if;
  insert into public.report_log (user_id) values (auth.uid());
  insert into public.content_reports (user_id, lesson_id, lesson_rev, kind, ref, ctx, note)
  values (auth.uid(), p_lesson, v_rev, p_kind, left(p_ref,60), left(p_ctx,300), coalesce(p_note,'')) returning id into v_id;
  return v_id;
end $$;

create or replace function public.teacher_content_reports(p_status text default 'open')
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform public.assert_teacher();
  return coalesce((select jsonb_agg(to_jsonb(t) order by t."createdAt" desc) from (
    select r.id, r.created_at as "createdAt", r.lesson_id as "lessonId", l.label, r.kind, r.ref, r.ctx, r.note, r.status,
           (r.lesson_rev is distinct from l.rev) as changed, coalesce(nullif(p.state->>'name',''), u.email) as who,
           r.user_id as "userId",
           exists (select 1 from public.report_blocks b where b.user_id = r.user_id) as blocked,
           (select count(*)::int from public.report_log g where g.user_id = r.user_id and g.created_at > now() - interval '1 day') as today
      from public.content_reports r
      join public.lessons l on l.id = r.lesson_id
      left join auth.users u on u.id = r.user_id
      left join public.progress p on p.user_id = r.user_id
     where r.status = coalesce(p_status,'open') order by r.created_at desc limit 200) t), '[]'::jsonb);
end $$;

create or replace function public.teacher_delete_report(p_id uuid)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform public.assert_teacher();
  delete from public.content_reports where id = p_id;
end $$;

create or replace function public.teacher_set_report_block(p_user uuid, p_blocked boolean)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform public.assert_teacher();
  if p_blocked then insert into public.report_blocks (user_id) values (p_user) on conflict do nothing;
  else delete from public.report_blocks where user_id = p_user; end if;
end $$;

create or replace function public.teacher_delete_app_version(p_code int)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform public.assert_teacher();
  -- حذف إصدار محظور يرفع الحظر عنه، فيجب إلغاء الحظر صراحةً أولاً
  if exists (select 1 from public.app_versions where code = p_code and not allowed) then raise exception 'ألغِ حظر الإصدار قبل حذفه'; end if;
  delete from public.app_versions where code = p_code;
end $$;

revoke all on function public.report_content(text,text,text,text,text), public.teacher_content_reports(text), public.teacher_delete_report(uuid), public.teacher_set_report_block(uuid,boolean), public.teacher_delete_app_version(int) from public, anon;
grant execute on function public.report_content(text,text,text,text,text), public.teacher_content_reports(text), public.teacher_delete_report(uuid), public.teacher_set_report_block(uuid,boolean), public.teacher_delete_app_version(int) to authenticated;
