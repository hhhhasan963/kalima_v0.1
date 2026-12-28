-- معاينة «كل الدروس» للمعلم: كل الدروس حتى المخفية (غير المنشورة) والمقفلة، مفتوحة بمحتواها كاملاً.
-- دالتان للمعلمين فقط (assert_teacher). شغّل الملف مرة واحدة في SQL Editor.

create or replace function public.teacher_preview_manifest(p_grade text)
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  return jsonb_build_object('lessons', coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', l.id, 'rev', l.rev, 'hidden', not l.published,
             'locked', not exists (select 1 from public.sentences s where s.lesson_id = l.id))
           order by l.id)
      from public.lessons l where l.grade = p_grade), '[]'::jsonb));
end;
$function$;

create or replace function public.teacher_preview_lessons(p_ids text[])
 returns jsonb
 language plpgsql
 stable
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if p_ids is null or cardinality(p_ids) > 500 then raise exception 'عدد الدروس كبير'; end if;
  return (
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', l.id, 'book', l.book_id, 'unit', l.unit, 'type', l.type, 'kind', l.kind, 'label', l.label, 'short', l.short,
      't', l.title, 'a', l.title_ar, 'access', l.access, 'rev', l.rev, 'free', (l.access = 'open'), 'hidden', not l.published,
      'locked', not exists (select 1 from public.sentences s where s.lesson_id = l.id),
      'SS', coalesce((
        select jsonb_agg(
          case when s.kind is null then jsonb_build_array(s.en, s.ar, s.para)
               else jsonb_build_array(s.en, s.ar, s.para, s.kind) end order by s.pos)
        from public.sentences s where s.lesson_id = l.id), '[]'::jsonb),
      'Q', coalesce((
        select jsonb_agg(
          case when q.is_tf then jsonb_build_object('q', q.question, 'tf', 1, 'a', q.answer, 'e', q.explanation)
               else jsonb_build_object('q', q.question, 'o', q.options, 'a', q.answer, 'e', q.explanation) end
          order by q.pos)
        from public.questions q where q.lesson_id = l.id and q.cat = 'comp' and q.var = 0), '[]'::jsonb),
      'QB', coalesce((
        select jsonb_agg(jsonb_build_object('id', g.gid, 'c', g.cat, 'r', g.ref, 'v', g.vs) order by g.p)
        from (
          select q.gid, q.cat, q.ref, min(q.pos) as p,
                 jsonb_agg(jsonb_strip_nulls(
                   case when q.is_tf
                        then jsonb_build_object('q', q.question, 'tf', 1, 'a', q.answer, 'e', q.explanation, 'qa', q.qa)
                        else jsonb_build_object('q', q.question, 'o', q.options, 'a', q.answer, 'e', q.explanation,
                                                'qa', q.qa, 'oa', q.oa) end) order by q.var) as vs
            from public.questions q where q.lesson_id = l.id
           group by q.gid, q.cat, q.ref) g), '[]'::jsonb),
      'K', coalesce((
        select jsonb_agg(jsonb_build_object('w', k.word, 'd', k.def_en, 'a', k.meaning_ar) order by k.pos)
        from public.lesson_keywords k where k.lesson_id = l.id), '[]'::jsonb),
      'W', coalesce((select jsonb_object_agg(w.word, w.meaning) from public.lesson_words w where w.lesson_id = l.id), '{}'::jsonb)
    ) order by b.sort_order, l.unit, array_position(array['u','f','s','r'], l.type)), '[]'::jsonb)
  from public.lessons l join public.books b on b.id = l.book_id
  where l.id = any(p_ids));
end;
$function$;

revoke all on function public.teacher_preview_manifest(text) from public, anon;
revoke all on function public.teacher_preview_lessons(text[]) from public, anon;
grant execute on function public.teacher_preview_manifest(text) to authenticated;
grant execute on function public.teacher_preview_lessons(text[]) to authenticated;
