-- تقرير أضعف الأسئلة لكل طالب (للمعلمين فقط). شغّله مرة واحدة في SQL Editor بعد quiz-bank-v3.sql.
-- teacher_student_weak(user, limit): أكثر الأسئلة والكلمات خطأً عند طالب واحد. يقرأ question_stats ولا يكتب شيئاً.
-- لا يُحتسب إلا ما ظهر للطالب مرتين فأكثر وأخطأ فيه مرة على الأقل. الحد الأقصى 50 صفاً.
begin;

create or replace function public.teacher_student_weak(p_user uuid, p_limit integer default 15)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if not exists (select 1 from auth.users where id = p_user) then
    raise exception 'المستخدم غير موجود';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(t) order by t.pct desc, t.wrong desc, t.seen desc)
      from (select s.lesson_id as "lessonId",
                   l.label,
                   s.gid,
                   case when s.gid like 'k:%' then 'word' else 'question' end as kind,
                   case when s.gid like 'k:%' then substr(s.gid, 3)
                        else coalesce(
                          (select q.question from public.questions q
                            where q.lesson_id = s.lesson_id and q.gid = s.gid and q.var = s.last_var limit 1),
                          (select q.question from public.questions q
                            where q.lesson_id = s.lesson_id and q.gid = s.gid order by q.var limit 1)) end as text,
                   case when s.gid like 'k:%' then
                     (select k.meaning_ar from public.lesson_keywords k
                       where k.lesson_id = s.lesson_id and lower(k.word) = lower(substr(s.gid, 3)) limit 1) end as meaning,
                   s.seen,
                   s.wrong,
                   round(s.wrong * 100.0 / s.seen)::int as pct,
                   s.last_at as "lastAt"
              from public.question_stats s
              join public.lessons l on l.id = s.lesson_id
             where s.user_id = p_user and s.wrong > 0 and s.seen >= 2
             order by s.wrong * 1.0 / s.seen desc, s.wrong desc, s.seen desc
             limit least(greatest(coalesce(p_limit, 15), 1), 50)) t), '[]'::jsonb);
end;
$function$;

revoke all on function public.teacher_student_weak(uuid, integer) from public, anon;
grant execute on function public.teacher_student_weak(uuid, integer) to authenticated;

commit;
