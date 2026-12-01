-- إصلاح دالة teacher_export_lesson («⬇ تحميل» في صفحة المعلم).
-- الخلل: الدالة تقرأ b.subject و b.stream من جدول books وهما غير موجودين فيه (موجودان في grades)،
--        وتحسب رقم الصف بـ substr(l.grade,2)::int وهذا يفشل مع معرّفات مثل english-g11-science.
-- الإصلاح: تقرأ المادة والرقم والفرع من جدول grades. نفس التوقيع ونفس الصلاحيات.
create or replace function public.teacher_export_lesson(p_id text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare r jsonb;
begin
  perform public.assert_teacher();
  select jsonb_build_object(
           'schema', 2, 'subject', g.subject, 'grade', g.number, 'stream', g.stream,
           'book', b.code, 'unit', l.unit, 'label', l.label, 'title', l.title, 'titleAr', l.title_ar,
           'sentences', coalesce((select jsonb_agg(
               case when s.kind is null then jsonb_build_array(s.en, s.ar, s.para)
                    else jsonb_build_array(s.en, s.ar, s.para, s.kind) end order by s.pos)
             from public.sentences s where s.lesson_id = l.id), '[]'::jsonb),
           'questions', coalesce((select jsonb_agg(
               case when q.is_tf then jsonb_build_object('q', q.question, 'tf', 1, 'a', q.answer, 'e', q.explanation)
                    else jsonb_build_object('q', q.question, 'o', q.options, 'a', q.answer, 'e', q.explanation) end
               order by q.pos)
             from public.questions q where q.lesson_id = l.id), '[]'::jsonb),
           'words', coalesce((select jsonb_object_agg(w.word, w.meaning)
             from public.lesson_words w where w.lesson_id = l.id), '{}'::jsonb))
    into r
    from public.lessons l
    join public.books b  on b.id = l.book_id
    join public.grades g on g.id = l.grade
   where l.id = p_id;
  if r is null then raise exception 'الدرس غير موجود: %', p_id; end if;
  return r;
end;
$function$;
