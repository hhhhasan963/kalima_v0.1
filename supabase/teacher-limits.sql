-- حدود كل معلم: عدد الطلاب، الصفوف، الدروس الخاصة. الفراغ (null) = القيمة الافتراضية.
alter table public.teachers
  add column if not exists max_students int check (max_students between 0 and 100000),
  add column if not exists grades text[],
  add column if not exists lesson_limit int check (lesson_limit between 0 and 1000);

-- سبب منع انضمام الطالب، أو null إن كان مسموحاً. المعلم الأساسي مستثنى.
create or replace function public.join_block(p_teacher uuid, p_student uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_teacher = (select default_teacher from public.app_settings where id = 1) then null
    when exists (select 1 from public.student_teacher where student_id = p_student and teacher_id = p_teacher) then null
    when t.grades is not null and exists (select 1 from public.student_grade g where g.student_id = p_student and not g.grade = any(t.grades)) then 'grade'
    when t.max_students is not null and (select count(*) from public.student_teacher where teacher_id = p_teacher) >= t.max_students then 'full'
  end from public.teachers t where t.user_id = p_teacher
$$;
revoke all on function public.join_block(uuid, uuid) from public, anon, authenticated;

create or replace function public.join_error(p_code text) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object('ok', false, 'error', p_code, 'message',
    case p_code when 'full' then 'اكتمل عدد طلاب هذا المعلم' else 'هذا المعلم لا يدرّس صفك' end)
$$;
revoke all on function public.join_error(text) from public, anon, authenticated;

create or replace function public.teacher_by_code(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v record; e text;
begin
  if auth.uid() is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  if (select count(*) from public.join_log where user_id = auth.uid() and created_at > now() - interval '1 hour') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'limit');
  end if;
  select user_id, display_name into v from public.teachers where code = upper(btrim(p_code));
  if not found then
    insert into public.join_log (user_id) values (auth.uid());
    return jsonb_build_object('ok', false, 'error', 'bad_code');
  end if;
  e := public.join_block(v.user_id, auth.uid());
  if e is not null then return public.join_error(e); end if;
  return jsonb_build_object('ok', true, 'name', coalesce(v.display_name, 'المعلم'), 'teacherId', v.user_id);
end $$;

create or replace function public.join_teacher(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; t uuid; e text;
begin
  if exists (select 1 from public.teachers where user_id = auth.uid()) then
    return jsonb_build_object('ok', false, 'error', 'is_teacher');
  end if;
  r := public.teacher_by_code(p_code);
  if not (r->>'ok')::boolean then return r; end if;
  t := (r->>'teacherId')::uuid;
  -- قفل صف المعلم ثم إعادة الفحص: يمنع تجاوز الحد عند انضمام طالبين معاً
  perform 1 from public.teachers where user_id = t for update;
  e := public.join_block(t, auth.uid());
  if e is not null then return public.join_error(e); end if;
  insert into public.student_teacher (student_id, teacher_id) values (auth.uid(), t)
  on conflict (student_id) do update set teacher_id = excluded.teacher_id, joined_at = now();
  return jsonb_build_object('ok', true, 'name', r->>'name');
end $$;

-- طالب صار في صف لا يدرّسه معلمه يعود إلى المعلم الأساسي
create or replace function public.student_grade_check_teacher() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.student_teacher st using public.teachers t
   where st.student_id = new.student_id and t.user_id = st.teacher_id
     and t.grades is not null and not new.grade = any(t.grades)
     and t.user_id is distinct from (select default_teacher from public.app_settings where id = 1);
  return new;
end $$;
revoke all on function public.student_grade_check_teacher() from public, anon, authenticated;
drop trigger if exists student_grade_check_teacher on public.student_grade;
create trigger student_grade_check_teacher after insert or update of grade on public.student_grade
  for each row execute function public.student_grade_check_teacher();

create or replace function public.teacher_save_my_lesson(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare r text; before_n int; after_n int; lim int;
begin
  perform public.assert_teacher();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'الملف ليس كائن JSON'; end if;
  if pg_column_size(p) > 300000 then raise exception 'الملف كبير جداً (الحد 300 كيلوبايت)'; end if;
  if jsonb_typeof(p->'sentences') = 'array' and jsonb_array_length(p->'sentences') > 600 then raise exception 'عدد الجمل كبير جداً (الحد 600)'; end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text));
  select count(*) into before_n from public.lessons where owner_id = auth.uid();
  perform set_config('kalima.owner', auth.uid()::text, true);
  r := public.import_lesson(p - 'free' - 'access', null, 'members');
  perform set_config('kalima.owner', '', true);
  select count(*) into after_n from public.lessons where owner_id = auth.uid();
  select coalesce(t.lesson_limit, s.private_lesson_limit) into lim
    from public.teachers t, public.app_settings s where t.user_id = auth.uid() and s.id = 1;
  -- تعديل نسخة موجودة مسموح حتى لو خُفّض الحد
  if after_n > before_n and after_n > lim then raise exception 'وصلت إلى الحد الأقصى للدروس الخاصة'; end if;
  return r;
end $$;

create or replace function public.teacher_lesson_quota() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_teacher();
  return jsonb_build_object('used', (select count(*) from public.lessons where owner_id = auth.uid()),
    'limit', (select coalesce(t.lesson_limit, s.private_lesson_limit) from public.teachers t, public.app_settings s where t.user_id = auth.uid() and s.id = 1));
end $$;

-- ---------- دوال لوحة التحكم ----------
create or replace function public.admin_list_teachers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'user_id', t.user_id, 'email', u.email, 'display_name', t.display_name, 'code', t.code,
      'is_default', t.user_id is not distinct from s.default_teacher,
      'students_count', (select count(*) from public.student_teacher st where st.teacher_id = t.user_id),
      'lessons_count', (select count(*) from public.lessons l where l.owner_id = t.user_id),
      'max_students', t.max_students, 'grades', t.grades, 'lesson_limit', t.lesson_limit
    ) order by t.created_at), '[]'::jsonb)
    from public.teachers t join auth.users u on u.id = t.user_id cross join public.app_settings s where s.id = 1);
end $$;

create or replace function public.admin_set_teacher_limits(p_user uuid, p_max_students int, p_grades text[], p_lesson_limit int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_grades is not null and (cardinality(p_grades) = 0 or exists (select 1 from unnest(p_grades) g where not exists (select 1 from public.grades where id = g))) then
    raise exception 'اختر صفاً صحيحاً واحداً على الأقل';
  end if;
  update public.teachers set max_students = p_max_students, grades = p_grades, lesson_limit = p_lesson_limit where user_id = p_user;
  if not found then raise exception 'هذا الحساب ليس معلماً'; end if;
end $$;

create or replace function public.admin_add_teacher(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return public.make_teacher(p_email, 'أضيف من لوحة التحكم');
end $$;

create or replace function public.admin_remove_teacher(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  if p_user = (select default_teacher from public.app_settings where id = 1) then raise exception 'عيّن معلماً أساسياً آخر أولاً'; end if;
  if p_user = auth.uid() then raise exception 'لا يمكنك إزالة حسابك'; end if;
  delete from public.teachers where user_id = p_user;
end $$;

create or replace function public.admin_get_settings() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  return (select jsonb_build_object('private_lesson_limit', private_lesson_limit) from public.app_settings where id = 1);
end $$;

create or replace function public.admin_set_private_lesson_limit(p_limit int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.assert_admin();
  update public.app_settings set private_lesson_limit = p_limit where id = 1;
end $$;

do $$
declare f text;
begin
  foreach f in array array['admin_list_teachers()', 'admin_set_teacher_limits(uuid,int,text[],int)', 'admin_add_teacher(text)',
                           'admin_remove_teacher(uuid)', 'admin_get_settings()', 'admin_set_private_lesson_limit(int)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
