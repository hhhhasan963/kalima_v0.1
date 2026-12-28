-- ============================================================================
-- كلمة — إحصاءات التمارين للمعلم (V0.25)
-- شغّله مرة واحدة في Supabase ← SQL Editor، بعد quiz-bank-v3.sql.
-- دالتان للمعلمين فقط (assert_teacher): الأولى ملخّص كل الدروس، والثانية تفاصيل درس واحد.
-- النتائج مجمّعة لكل الطلاب (أعداد ونسب) ولا تكشف أسماء ولا بريد أي طالب.
-- تُحسب من محاولات الاختبار الفعلية فقط (quiz_attempts) وتستثني «إعادة محاولة الأخطاء» لأنها تدريب.
-- ============================================================================
begin;

create or replace function public.teacher_quiz_overview(p_days integer default 30)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_from timestamptz;
begin
  perform public.assert_teacher();
  v_from := case when p_days is null then '-infinity'::timestamptz
                 else now() - make_interval(days => least(greatest(p_days, 1), 3650)) end;
  return jsonb_build_object(
    'days', p_days,
    'attempts', (select count(*)::int from public.quiz_attempts a where not a.retry and a.created_at >= v_from),
    'students', (select count(distinct a.user_id)::int from public.quiz_attempts a where not a.retry and a.created_at >= v_from),
    'avg', (select round(avg(a.correct * 100.0 / a.total))::int from public.quiz_attempts a where not a.retry and a.created_at >= v_from),
    -- عدد المحاولات في كل يوم من آخر 14 يوماً
    'daily', coalesce((
      select jsonb_agg(jsonb_build_object('d', to_char(d.day, 'YYYY-MM-DD'), 'n', coalesce(c.n, 0)) order by d.day)
        from generate_series(current_date - 13, current_date, interval '1 day') as d(day)
        left join (select a.created_at::date as day, count(*)::int as n
                     from public.quiz_attempts a
                    where not a.retry and a.created_at >= current_date - 13
                    group by 1) c on c.day = d.day::date), '[]'::jsonb),
    'lessons', coalesce((
      select jsonb_agg(to_jsonb(t) order by t.attempts desc, t.last desc)
        from (select l.id, l.label, l.title, l.title_ar as "titleAr",
                     count(*)::int as attempts,
                     count(distinct a.user_id)::int as students,
                     round(avg(a.correct * 100.0 / a.total))::int as avg,
                     max(a.created_at) as last
                from public.quiz_attempts a
                join public.lessons l on l.id = a.lesson_id
               where not a.retry and a.created_at >= v_from
               group by l.id, l.label, l.title, l.title_ar) t), '[]'::jsonb)
  );
end;
$function$;

create or replace function public.teacher_quiz_lesson(p_lesson text, p_days integer default 30)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
declare
  v_from timestamptz;
begin
  perform public.assert_teacher();
  if not exists (select 1 from public.lessons l where l.id = p_lesson) then
    raise exception 'الدرس غير موجود: %', p_lesson;
  end if;
  v_from := case when p_days is null then '-infinity'::timestamptz
                 else now() - make_interval(days => least(greatest(p_days, 1), 3650)) end;
  return jsonb_build_object(
    'lesson', (select jsonb_build_object('id', l.id, 'label', l.label, 'title', l.title, 'titleAr', l.title_ar)
                 from public.lessons l where l.id = p_lesson),
    'days', p_days,
    'attempts', (select count(*)::int from public.quiz_attempts a
                  where a.lesson_id = p_lesson and not a.retry and a.created_at >= v_from),
    'students', (select count(distinct a.user_id)::int from public.quiz_attempts a
                  where a.lesson_id = p_lesson and not a.retry and a.created_at >= v_from),
    'avg', (select round(avg(a.correct * 100.0 / a.total))::int from public.quiz_attempts a
             where a.lesson_id = p_lesson and not a.retry and a.created_at >= v_from),
    -- نتيجة كل قسم: صح/خطأ (tf) · اختيار (mcq) · مفردات وكلمات مفتاحية (words)
    'sections', coalesce((
      select jsonb_object_agg(s.k, jsonb_build_object('c', s.c, 't', s.t))
        from (select e.key as k, sum((e.value->>0)::int)::int as c, sum((e.value->>1)::int)::int as t
                from public.quiz_attempts a
               cross join lateral jsonb_each(a.sections) e
               where a.lesson_id = p_lesson and not a.retry and a.created_at >= v_from
                 and jsonb_typeof(e.value) = 'array'
               group by e.key) s), '{}'::jsonb),
    -- الأسئلة (مجموعات): الأكثر خطأً أولاً. seen = مرات الإجابة، students = عدد الطلاب المختلفين
    'questions', coalesce((
      select jsonb_agg(to_jsonb(q) order by q.wrong_pct desc, q.seen desc)
        from (select x.gid,
                     coalesce(c.cat, case when x.gid like 'k:%' then 'key' else 'comp' end) as cat,
                     coalesce(c.question, case when x.gid like 'k:%' then 'Key word: ' || substr(x.gid, 3) else x.gid end) as q,
                     x.seen, x.wrong, x.students,
                     round(x.wrong * 100.0 / x.seen)::int as wrong_pct
                from (select e->>'g' as gid,
                             count(*)::int as seen,
                             count(*) filter (where not coalesce((e->>'ok')::boolean, false))::int as wrong,
                             count(distinct a.user_id)::int as students
                        from public.quiz_attempts a
                       cross join lateral jsonb_array_elements(a.answers) e
                       where a.lesson_id = p_lesson and not a.retry and a.created_at >= v_from
                       group by 1) x
                left join lateral (select qq.question, qq.cat from public.questions qq
                                    where qq.lesson_id = p_lesson and qq.gid = x.gid
                                    order by qq.var limit 1) c on true
               order by wrong_pct desc, seen desc
               limit 300) q), '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.teacher_quiz_overview(integer) from public, anon;
revoke all on function public.teacher_quiz_lesson(text, integer) from public, anon;
grant execute on function public.teacher_quiz_overview(integer) to authenticated;
grant execute on function public.teacher_quiz_lesson(text, integer) to authenticated;

commit;
