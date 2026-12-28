-- نظام التحقق من الإصدار (يوازي check_app_version في تطبيقك الآخر). شغّله مرة واحدة في SQL Editor.
-- الجدول لا يقرؤه أحد مباشرة (RLS بلا سياسات)؛ الدالة وحدها تُرجع بيانات عامة للتطبيق (مسموحة لـ anon).
create table if not exists public.app_versions (
  code int primary key,                         -- versionCode = الرئيسي*1000 + الفرعي (V0.49 ← 49)
  name text not null,                           -- 'V0.49'
  allowed boolean not null default true,        -- false ← هذه النسخة محظورة
  mandatory boolean not null default false,     -- true على الأحدث ← كل ما هو أقدم منه يُمنع
  links jsonb not null default '{}'::jsonb,     -- {"تنزيل مباشر": "https://..."}
  notes text,
  created_at timestamptz not null default now()
);
alter table public.app_versions enable row level security;
revoke all on public.app_versions from anon, authenticated;

-- status: ok | optional | blocked. الأحدث = أعلى نسخة مسموحة.
--   · نسخة مرسَلة محظورة (allowed = false)             ← blocked
--   · أقدم من الأحدث والأحدث mandatory                   ← blocked، وإلا optional
--   · مساوية للأحدث أو أعلى منه (نسخة تجريبية) أو الجدول فارغ ← ok
--   · رقم غير موجود في الجدول لكنه أقدم من الأحدث        ← optional (أو blocked إن كان الأحدث mandatory)
create or replace function public.check_app_version(p_version_code int)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare lat public.app_versions; cur public.app_versions; v int := coalesce(p_version_code, 0); st text := 'ok';
begin
  select * into lat from public.app_versions where allowed order by code desc limit 1;
  if lat.code is null then return jsonb_build_object('status', 'ok'); end if;
  select * into cur from public.app_versions where code = v;
  if cur.code is not null and not cur.allowed then
    st := 'blocked';
  elsif v < lat.code then
    st := case when lat.mandatory then 'blocked' else 'optional' end;
  end if;
  return jsonb_build_object('status', st, 'latest_name', lat.name, 'latest_code', lat.code,
                            'links', lat.links, 'notes', coalesce(lat.notes, ''));
end;
$function$;

revoke all on function public.check_app_version(int) from public;
grant execute on function public.check_app_version(int) to anon, authenticated;

-- ===== إصدار نسخة جديدة =====
-- insert into public.app_versions (code, name, links, notes) values
--   (49, 'V0.49', '{"تنزيل مباشر": "https://example.com/kalima-V0.49.apk"}'::jsonb, E'ما الجديد:\n- ...');
-- جعل التحديث إجبارياً:  update public.app_versions set mandatory = true where code = 49;
-- حظر نسخة قديمة:         update public.app_versions set allowed = false where code = 45;

-- نسخة الأساس الحالية (لا تحدّث أحداً: أول نسخة فيها الفحص هي V0.49)
insert into public.app_versions (code, name, notes) values (48, 'V0.48', '') on conflict (code) do nothing;
