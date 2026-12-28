-- الحماية الثانية على الخادم + دوال إدارة الإصدارات للمعلمين. بعد app-versions.sql، تُشغَّل مرة واحدة.
-- التطبيق يرسل رقم نسخته في رأس x-app-version مع كل طلب. إن كانت النسخة محظورة رفضت الدوال الحساسة
-- وجدول progress الطلب برسالة blocked_version. بلا رأس (نسخة قديمة أو استدعاء داخلي) ← مسموح.

-- حالة رقم نسخة: ok | optional | blocked (المنطق نفسه في check_app_version)
create or replace function public.app_version_status(v int)
 returns text
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare lat public.app_versions; cur public.app_versions;
begin
  select * into lat from public.app_versions where allowed order by code desc limit 1;
  if lat.code is null then return 'ok'; end if;
  select * into cur from public.app_versions where code = v;
  if cur.code is not null and not cur.allowed then return 'blocked'; end if;
  if v < lat.code then return case when lat.mandatory then 'blocked' else 'optional' end; end if;
  return 'ok';
end;
$function$;

create or replace function public.check_app_version(p_version_code int)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare lat public.app_versions;
begin
  select * into lat from public.app_versions where allowed order by code desc limit 1;
  if lat.code is null then return jsonb_build_object('status', 'ok'); end if;
  return jsonb_build_object('status', public.app_version_status(coalesce(p_version_code, 0)),
                            'latest_name', lat.name, 'latest_code', lat.code,
                            'links', lat.links, 'notes', coalesce(lat.notes, ''));
end;
$function$;

create or replace function public.assert_app_version()
 returns void
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare h text;
begin
  begin
    h := nullif(current_setting('request.headers', true), '')::json ->> 'x-app-version';
  exception when others then
    h := null;
  end;
  if h is null or h !~ '^[0-9]{1,6}$' then return; end if;
  if public.app_version_status(h::int) = 'blocked' then
    raise exception 'blocked_version' using errcode = 'P0001';
  end if;
end;
$function$;

create or replace function public.app_version_ok()
 returns boolean
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_app_version();
  return true;
end;
$function$;

revoke all on function public.app_version_status(int) from public, anon, authenticated;
revoke all on function public.assert_app_version() from public;
revoke all on function public.app_version_ok() from public;
grant execute on function public.assert_app_version() to anon, authenticated;
grant execute on function public.app_version_ok() to anon, authenticated;

-- حقن الفحص في الدوال التي تكتب بيانات الطالب (بعد أول begin، ولا يتكرر إن شُغّل الملف ثانية)
do $$
declare r record; def text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public'
              and p.proname in ('record_quiz', 'register_push_token', 'set_push_muted', 'mark_notifications_read', 'delete_my_notifications')
  loop
    def := pg_get_functiondef(r.oid);
    if def like '%assert_app_version%' then continue; end if;
    def := regexp_replace(def, E'\\mbegin\\M', E'begin\n  perform public.assert_app_version();', 'i');
    execute def;
  end loop;
end $$;

-- جدول التقدّم (يُكتب مباشرة لا عبر دالة): سياسة تقييدية تُضاف إلى السياسات الحالية
drop policy if exists "app version insert" on public.progress;
create policy "app version insert" on public.progress as restrictive for insert to authenticated with check (public.app_version_ok());
drop policy if exists "app version update" on public.progress;
create policy "app version update" on public.progress as restrictive for update to authenticated using (true) with check (public.app_version_ok());

-- ===== إدارة الإصدارات (للمعلمين فقط) =====
create or replace function public.teacher_app_versions()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return coalesce((select jsonb_agg(to_jsonb(v) order by v.code desc)
                     from (select code, name, allowed, mandatory, links, coalesce(notes, '') as notes, created_at
                             from public.app_versions) v), '[]'::jsonb);
end;
$function$;

-- يضيف إصداراً أو يعدّل رابطه وملاحظاته. الرقم يُشتق من الاسم (V0.50 ← 50) فلا يختلفان. الروابط https فقط
create or replace function public.teacher_save_app_version(p_name text, p_links jsonb, p_notes text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare m text[]; v_code int; k text; u text; clean jsonb := '{}'::jsonb;
begin
  perform public.assert_teacher();
  m := regexp_match(coalesce(p_name, ''), '^V([0-9]+)\.([0-9]{1,2})$');
  if m is null then raise exception 'اسم الإصدار يجب أن يكون مثل V0.50'; end if;
  v_code := m[1]::int * 1000 + m[2]::int;
  if v_code < 1 then raise exception 'رقم إصدار غير صالح'; end if;
  if p_links is not null and jsonb_typeof(p_links) = 'object' then
    for k, u in select key, value #>> '{}' from jsonb_each(p_links) loop
      if u !~* '^https://[^[:space:]]+$' then raise exception 'الرابط لا يبدأ بـ https://'; end if;
      clean := clean || jsonb_build_object(left(k, 40), u);
    end loop;
  end if;
  if (select count(*) from jsonb_object_keys(clean)) > 4 then raise exception 'الحد الأقصى أربعة روابط'; end if;
  if clean = '{}'::jsonb and exists (select 1 from public.app_versions where code = v_code and mandatory) then
    raise exception 'لا يمكن إفراغ روابط إصدار إجباري. ألغِ الإجباري أولاً';
  end if;
  insert into public.app_versions (code, name, links, notes) values (v_code, p_name, clean, left(coalesce(p_notes, ''), 2000))
  on conflict (code) do update set name = excluded.name, links = excluded.links, notes = excluded.notes;
  return jsonb_build_object('code', v_code);
end;
$function$;

-- تغيير حالة إصدار: p_allowed = false ← محظور، p_mandatory = true ← إجباري (يُعتدّ به على الأحدث فقط)
create or replace function public.teacher_set_app_flags(p_code int, p_allowed boolean, p_mandatory boolean)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if p_mandatory and exists (select 1 from public.app_versions where code = p_code and links = '{}'::jsonb) then
    raise exception 'أضف رابط تنزيل قبل جعل الإصدار إجبارياً';
  end if;
  update public.app_versions set allowed = coalesce(p_allowed, allowed), mandatory = coalesce(p_mandatory, mandatory) where code = p_code;
  if not found then raise exception 'الإصدار غير موجود'; end if;
end;
$function$;

revoke all on function public.teacher_app_versions() from public, anon;
revoke all on function public.teacher_save_app_version(text, jsonb, text) from public, anon;
revoke all on function public.teacher_set_app_flags(int, boolean, boolean) from public, anon;
grant execute on function public.teacher_app_versions() to authenticated;
grant execute on function public.teacher_save_app_version(text, jsonb, text) to authenticated;
grant execute on function public.teacher_set_app_flags(int, boolean, boolean) to authenticated;
