-- واجبات من المعلم: درس (اختباره) بموعد نهائي، لكل الطلاب أو لمحددين. الإنجاز يُستنتج من quiz_attempts. شغّله مرة واحدة.
-- يُعدّ الواجب منجزاً إذا أنهى الطالب بعد إنشائه محاولة عادية (لا «إعادة») في الدرس بـ 5 أسئلة فأكثر وبنسبة ≥ الحد الأدنى.
-- تنبيه: نتيجة المحاولة يرسلها التطبيق (لا يصحّحها الخادم)، فهذا استدلال على الاجتهاد لا درجة رسمية.
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  lesson_id text not null references public.lessons(id) on delete cascade,
  title text,                                    -- ملاحظة للطلاب (اختيارية)
  due_at timestamptz not null,
  min_pct int not null default 0 check (min_pct between 0 and 100),
  user_ids uuid[],                               -- null = كل الطلاب (الذين سجّلوا قبل إنشاء الواجب)
  status text not null default 'active' check (status in ('active', 'cancelled'))
);
create index if not exists assignments_active on public.assignments (due_at desc) where status = 'active';
alter table public.assignments enable row level security;    -- بلا سياسات: الوصول عبر الدوال فقط
revoke all on public.assignments from anon, authenticated;

create or replace function public.teacher_create_assignment(p_lesson text, p_title text, p_due timestamptz, p_min_pct int, p_user_ids uuid[])
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_id uuid;
begin
  perform public.assert_teacher();
  if not exists (select 1 from public.lessons where id = p_lesson and published and coalesce(access, '') <> 'closed') then raise exception 'الدرس غير موجود أو غير منشور أو مقفل'; end if;
  if p_due is null or p_due < now() + interval '5 minutes' or p_due > now() + interval '180 days' then raise exception 'الموعد يجب أن يكون بعد 5 دقائق على الأقل وخلال 180 يوماً'; end if;
  if char_length(coalesce(p_title, '')) > 120 then raise exception 'الملاحظة أطول من 120 حرفاً'; end if;
  if p_user_ids is not null and (cardinality(p_user_ids) = 0 or cardinality(p_user_ids) > 5000) then raise exception 'قائمة الطلاب غير صالحة'; end if;
  insert into public.assignments (created_by, lesson_id, title, due_at, min_pct, user_ids)
  values (auth.uid(), p_lesson, nullif(trim(coalesce(p_title, '')), ''), p_due, coalesce(p_min_pct, 0), p_user_ids)
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$function$;

create or replace function public.teacher_cancel_assignment(p_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  update public.assignments set status = 'cancelled' where id = p_id;
end;
$function$;

-- قائمة الواجبات الفعّالة مع الأعداد: المستهدفون / أنجزوا / أنجزوا متأخرين
create or replace function public.teacher_assignments()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return coalesce((
    with a as (select * from public.assignments where status = 'active' order by due_at desc limit 50),
    t as (select a.id aid, u.id uid from a join auth.users u
            on ((a.user_ids is null and u.created_at <= a.created_at) or u.id = any(a.user_ids))
            join public.lessons al on al.id = a.lesson_id
           where not exists (select 1 from public.teachers x where x.user_id = u.id)
             and exists (select 1 from public.progress p where p.user_id = u.id and p.state->>'grade' = al.grade)),
    d as (select a.id aid, qa.user_id uid, min(qa.created_at) done_at
            from a join public.quiz_attempts qa on qa.lesson_id = a.lesson_id and not qa.retry and qa.created_at >= a.created_at
                                                and qa.total >= 5 and qa.correct * 100 >= a.min_pct * qa.total
           group by a.id, qa.user_id)
    select jsonb_agg(jsonb_build_object(
             'id', a.id, 'lessonId', a.lesson_id, 'label', l.label, 'title', a.title, 'dueAt', a.due_at, 'minPct', a.min_pct,
             'createdAt', a.created_at, 'picked', coalesce(cardinality(a.user_ids), 0),
             'targeted', (select count(*) from t where t.aid = a.id),
             'done', (select count(*) from t join d on d.aid = t.aid and d.uid = t.uid where t.aid = a.id),
             'late', (select count(*) from t join d on d.aid = t.aid and d.uid = t.uid where t.aid = a.id and d.done_at > a.due_at)
           ) order by a.due_at desc)
      from a join public.lessons l on l.id = a.lesson_id), '[]'::jsonb);
end;
$function$;

-- تفصيل واجب: كل مستهدف وحالته (done | late | pending | overdue) وأفضل نتيجة له منذ إنشاء الواجب
create or replace function public.teacher_assignment_detail(p_id uuid)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare a public.assignments;
begin
  perform public.assert_teacher();
  select * into a from public.assignments where id = p_id;
  if a.id is null then raise exception 'الواجب غير موجود'; end if;
  return jsonb_build_object(
    'id', a.id, 'lessonId', a.lesson_id, 'label', (select label from public.lessons where id = a.lesson_id),
    'title', a.title, 'dueAt', a.due_at, 'minPct', a.min_pct, 'status', a.status,
    'students', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.uid, 'who', s.who, 'doneAt', s.done_at, 'pct', s.best,
               'status', case when s.done_at is null then (case when now() > a.due_at then 'overdue' else 'pending' end)
                              when s.done_at > a.due_at then 'late' else 'done' end)
             order by s.done_at is null desc, s.who)
        from (select u.id uid,
                     coalesce(nullif(p.state->>'name', ''), u.email) as who,
                     (select min(qa.created_at) from public.quiz_attempts qa
                       where qa.user_id = u.id and qa.lesson_id = a.lesson_id and not qa.retry and qa.created_at >= a.created_at
                         and qa.total >= 5 and qa.correct * 100 >= a.min_pct * qa.total) as done_at,
                     (select max(qa.correct * 100 / nullif(qa.total, 0)) from public.quiz_attempts qa
                       where qa.user_id = u.id and qa.lesson_id = a.lesson_id and not qa.retry and qa.created_at >= a.created_at) as best
                from auth.users u left join public.progress p on p.user_id = u.id
               where ((a.user_ids is null and u.created_at <= a.created_at) or u.id = any(a.user_ids))
                 and not exists (select 1 from public.teachers x where x.user_id = u.id)
                 and p.state->>'grade' = (select grade from public.lessons where id = a.lesson_id)) s), '[]'::jsonb));
end;
$function$;

-- الطالب: واجباته (الفعّالة له) مع حالة إنجاز كل واحد
create or replace function public.my_assignments()
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare v_uid uuid := auth.uid(); v_since timestamptz;
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if exists (select 1 from public.teachers where user_id = v_uid) then return '[]'::jsonb; end if;
  select created_at into v_since from auth.users where id = v_uid;
  return coalesce((
    select jsonb_agg(to_jsonb(r) order by r."dueAt")
      from (select a.id, a.lesson_id as "lessonId", l.label, l.title as "lessonTitle", l.title_ar as "lessonTitleAr",
                   a.title as note, a.due_at as "dueAt", a.min_pct as "minPct", d.done_at as "doneAt",
                   (d.done_at is not null) as done, coalesce(d.done_at > a.due_at, false) as late
              from public.assignments a
              join public.lessons l on l.id = a.lesson_id
              left join lateral (select min(qa.created_at) as done_at from public.quiz_attempts qa
                                  where qa.user_id = v_uid and qa.lesson_id = a.lesson_id and not qa.retry and qa.created_at >= a.created_at
                                    and qa.total >= 5 and qa.correct * 100 >= a.min_pct * qa.total) d on true
             where a.status = 'active'
               and l.published and coalesce(l.access, '') <> 'closed'
               and exists (select 1 from public.progress p where p.user_id = v_uid and p.state->>'grade' = l.grade)
               and a.due_at > now() - interval '30 days'
               and ((a.user_ids is null and v_since <= a.created_at) or v_uid = any(a.user_ids))) r), '[]'::jsonb);
end;
$function$;

revoke all on function public.teacher_create_assignment(text, text, timestamptz, int, uuid[]) from public, anon;
revoke all on function public.teacher_cancel_assignment(uuid) from public, anon;
revoke all on function public.teacher_assignments() from public, anon;
revoke all on function public.teacher_assignment_detail(uuid) from public, anon;
revoke all on function public.my_assignments() from public, anon;
grant execute on function public.teacher_create_assignment(text, text, timestamptz, int, uuid[]) to authenticated;
grant execute on function public.teacher_cancel_assignment(uuid) to authenticated;
grant execute on function public.teacher_assignments() to authenticated;
grant execute on function public.teacher_assignment_detail(uuid) to authenticated;
grant execute on function public.my_assignments() to authenticated;
