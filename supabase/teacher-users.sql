-- ============================================================================
-- كلمة — إدارة المستخدمين للمعلم
-- شغّله مرة واحدة في Supabase ← SQL Editor (بعد quiz-bank-v3.sql و teacher-quiz-stats.sql).
-- أربع دوال للمعلمين فقط (كلها تستدعي assert_teacher()، ولا يستطيع تنفيذها الزائر ولا الطالب):
--   teacher_list_users()               قائمة كل المستخدمين مع نشاطهم
--   teacher_set_teacher(user, on)      منح صلاحية معلم أو سحبها
--   teacher_delete_user(user)          حذف مستخدم وكل بياناته
--   teacher_student_overview(user)     تقدّم طالب واحد: دروسه ونتائجه
-- الحماية: لا تستطيع سحب صلاحيتك ولا حذف حسابك، ولا حذف معلم قبل سحب صلاحيته، ولا سحب آخر معلم.
-- ============================================================================
begin;

create or replace function public.teacher_list_users()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return coalesce((
    select jsonb_agg(to_jsonb(t) order by t.created_at desc)
      from (select u.id,
                   u.email,
                   u.created_at,
                   u.last_sign_in_at as "lastSeen",
                   (u.email_confirmed_at is not null) as confirmed,
                   (tc.user_id is not null) as "isTeacher",
                   nullif(p.state->>'name', '') as name,
                   case when p.state->>'xp' ~ '^[0-9]{1,9}$' then (p.state->>'xp')::int else 0 end as xp,
                   case when p.state->>'st' ~ '^[0-9]{1,9}$' then (p.state->>'st')::int else 0 end as streak,
                   (select count(*)::int
                      from jsonb_each(case when jsonb_typeof(p.state->'bp') = 'object' then p.state->'bp' else '{}'::jsonb end) e
                     where case when jsonb_typeof(e.value) = 'number' then (e.value #>> '{}')::numeric > 0 else false end) as "lessonsDone",
                   (select count(*)::int from public.quiz_attempts a where a.user_id = u.id and not a.retry) as attempts,
                   (select round(avg(a.correct * 100.0 / a.total))::int
                      from public.quiz_attempts a where a.user_id = u.id and not a.retry) as avg,
                   (select max(a.created_at) from public.quiz_attempts a where a.user_id = u.id) as "lastAttempt"
              from auth.users u
              left join public.teachers tc on tc.user_id = u.id
              left join public.progress p on p.user_id = u.id
             limit 2000) t), '[]'::jsonb);
end;
$function$;

create or replace function public.teacher_set_teacher(p_user uuid, p_on boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'المستخدم غير موجود';
  end if;
  if p_on then
    insert into public.teachers (user_id, note)
    select p_user, 'منح من لوحة المعلم'
     where not exists (select 1 from public.teachers where user_id = p_user);
  else
    if p_user = auth.uid() then raise exception 'لا يمكنك سحب صلاحية المعلم من حسابك أنت'; end if;
    if (select count(*) from public.teachers) <= 1 then raise exception 'لا يمكن سحب صلاحية آخر معلم'; end if;
    delete from public.teachers where user_id = p_user;
  end if;
  return jsonb_build_object('ok', true);
end;
$function$;

create or replace function public.teacher_delete_user(p_user uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if p_user = auth.uid() then raise exception 'لا يمكنك حذف حسابك أنت'; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'المستخدم غير موجود'; end if;
  if exists (select 1 from public.teachers where user_id = p_user) then
    raise exception 'هذا الحساب معلم: اسحب صلاحية المعلم منه أولاً ثم احذفه';
  end if;
  -- بياناته أولاً صراحةً (لا نعتمد على ON DELETE CASCADE)، ثم الحساب نفسه
  delete from public.quiz_attempts where user_id = p_user;
  delete from public.question_stats where user_id = p_user;
  delete from public.progress where user_id = p_user;
  delete from auth.users where id = p_user;
  return jsonb_build_object('ok', true);
end;
$function$;

create or replace function public.teacher_student_overview(p_user uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_user jsonb;
begin
  perform public.assert_teacher();
  select to_jsonb(t) into v_user
    from (select u.id, u.email, u.created_at, u.last_sign_in_at as "lastSeen",
                 (tc.user_id is not null) as "isTeacher",
                 nullif(p.state->>'name', '') as name,
                 case when p.state->>'xp' ~ '^[0-9]{1,9}$' then (p.state->>'xp')::int else 0 end as xp,
                 case when p.state->>'st' ~ '^[0-9]{1,9}$' then (p.state->>'st')::int else 0 end as streak
            from auth.users u
            left join public.teachers tc on tc.user_id = u.id
            left join public.progress p on p.user_id = u.id
           where u.id = p_user) t;
  if v_user is null then raise exception 'المستخدم غير موجود'; end if;
  return jsonb_build_object(
    'user', v_user,
    -- لكل درس حاول فيه: عدد المحاولات ومتوسط النتيجة وأفضلها وآخر محاولة (بدون «إعادة محاولة الأخطاء»)
    'lessons', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.last desc)
        from (select l.id, l.label, l.title, l.title_ar as "titleAr",
                     count(*)::int as attempts,
                     round(avg(a.correct * 100.0 / a.total))::int as avg,
                     max(round(a.correct * 100.0 / a.total))::int as best,
                     max(a.created_at) as last
                from public.quiz_attempts a
                join public.lessons l on l.id = a.lesson_id
               where a.user_id = p_user and not a.retry
               group by l.id, l.label, l.title, l.title_ar) t), '[]'::jsonb),
    -- آخر 15 محاولة
    'recent', coalesce((
      select jsonb_agg(to_jsonb(t))
        from (select l.label, a.correct, a.total, a.secs, a.created_at as at
                from public.quiz_attempts a
                join public.lessons l on l.id = a.lesson_id
               where a.user_id = p_user and not a.retry
               order by a.created_at desc limit 15) t), '[]'::jsonb)
  );
end;
$function$;

commit;
