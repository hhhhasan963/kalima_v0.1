-- ============================================================================
-- كلمة — بنك الأسئلة الجديد (schema 3): مجموعات أسئلة بعدة صيغ، كلمات مفتاحية، وسجل نتائج الطالب
-- شغّله مرة واحدة في Supabase ← SQL Editor. كل التعديلات إضافية ولا تغيّر الدروس الحالية.
-- ============================================================================
begin;

-- ---------- 1) جدول الأسئلة: أعمدة جديدة (كل صف = صيغة واحدة من مجموعة) ----------
alter table public.questions
  add column if not exists gid text,                                   -- معرّف المجموعة (ثابت داخل الدرس)
  add column if not exists var integer not null default 0,             -- رقم الصيغة داخل المجموعة
  add column if not exists cat  text not null default 'comp',          -- comp فهم النص | vocab مفردات
  add column if not exists ref  jsonb not null default '[]'::jsonb,    -- أرقام الجمل المرتبطة
  add column if not exists qa   text,                                  -- ترجمة السؤال
  add column if not exists oa   jsonb;                                 -- ترجمة الخيارات (بنفس ترتيب options)

-- الأسئلة الحالية: كل سؤال مجموعة قائمة بنفسها (q1, q2, ...) بنفس ترتيبها
update public.questions set gid = 'q' || (pos + 1) where gid is null;
alter table public.questions alter column gid set not null;

alter table public.questions
  add constraint questions_cat_check check (cat in ('comp', 'vocab')),
  add constraint questions_ref_check check (jsonb_typeof(ref) = 'array'),
  add constraint questions_oa_check  check (oa is null or (not is_tf and jsonb_typeof(oa) = 'array'
                                            and jsonb_array_length(oa) = jsonb_array_length(options))),
  add constraint questions_lesson_gid_var_key unique (lesson_id, gid, var);

-- ---------- 2) الكلمات المفتاحية ----------
create table if not exists public.lesson_keywords (
  lesson_id  text    not null references public.lessons(id) on update cascade on delete cascade,
  word       text    not null,
  def_en     text    not null,
  meaning_ar text    not null default '',
  pos        integer not null default 0,
  primary key (lesson_id, word)
);
alter table public.lesson_keywords enable row level security;
grant select on public.lesson_keywords to anon, authenticated;

drop policy if exists "guests read open keywords" on public.lesson_keywords;
create policy "guests read open keywords" on public.lesson_keywords for select to anon
  using (exists (select 1 from public.lessons l join public.grades g on g.id = l.grade
                  where l.id = lesson_keywords.lesson_id and l.published
                    and l.access = 'open' and g.access = 'open'));

drop policy if exists "members read unlocked keywords" on public.lesson_keywords;
create policy "members read unlocked keywords" on public.lesson_keywords for select to authenticated
  using (exists (select 1 from public.lessons l join public.grades g on g.id = l.grade
                  where l.id = lesson_keywords.lesson_id and l.published
                    and l.access <> 'closed' and g.access in ('open', 'members')));

-- ---------- 3) سجل نتائج الطالب ----------
create table if not exists public.quiz_attempts (
  id         uuid        primary key,                                    -- يولّده الجهاز (يمنع التكرار عند إعادة الرفع)
  user_id    uuid        not null references auth.users(id) on delete cascade,
  lesson_id  text        not null references public.lessons(id) on update cascade on delete cascade,
  total      integer     not null check (total between 1 and 200),
  correct    integer     not null check (correct >= 0),
  secs       integer     not null default 0 check (secs >= 0),
  retry      boolean     not null default false,
  sections   jsonb       not null default '{}'::jsonb,
  answers    jsonb       not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  constraint quiz_attempts_correct_le_total check (correct <= total)
);
create index if not exists quiz_attempts_user_lesson_idx on public.quiz_attempts (user_id, lesson_id, created_at desc);
alter table public.quiz_attempts enable row level security;
grant select on public.quiz_attempts to authenticated;
drop policy if exists "own attempts select" on public.quiz_attempts;
create policy "own attempts select" on public.quiz_attempts for select to authenticated
  using ((select auth.uid()) = user_id);

create table if not exists public.question_stats (
  user_id   uuid        not null references auth.users(id) on delete cascade,
  lesson_id text        not null references public.lessons(id) on update cascade on delete cascade,
  gid       text        not null,
  seen      integer     not null default 0,
  wrong     integer     not null default 0,
  last_ok   boolean     not null,
  last_var  integer     not null default 0,
  last_at   timestamptz not null default now(),
  primary key (user_id, lesson_id, gid)
);
alter table public.question_stats enable row level security;
grant select on public.question_stats to authenticated;
drop policy if exists "own stats select" on public.question_stats;
create policy "own stats select" on public.question_stats for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------- 4) تسجيل محاولة (الكتابة الوحيدة المسموحة على الجدولين) ----------
create or replace function public.record_quiz(p jsonb)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_uid uuid := (select auth.uid());
  v_id uuid;
  v_lesson text;
  v_ans jsonb;
  v_total int;
  v_correct int;
  v_ins int;
begin
  if v_uid is null then raise exception 'يجب تسجيل الدخول' using errcode = '42501'; end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'بيانات المحاولة غير صالحة'; end if;
  v_id := (p->>'id')::uuid;
  v_lesson := p->>'lesson';
  v_ans := coalesce(p->'answers', '[]'::jsonb);
  if jsonb_typeof(v_ans) <> 'array' or jsonb_array_length(v_ans) < 1 or jsonb_array_length(v_ans) > 200 then
    raise exception 'عدد الإجابات غير صالح';
  end if;
  if not exists (select 1 from public.lessons l where l.id = v_lesson and l.published) then
    raise exception 'الدرس غير موجود';
  end if;
  select count(*), count(*) filter (where (a->>'ok')::boolean)
    into v_total, v_correct
    from jsonb_array_elements(v_ans) a;

  insert into public.quiz_attempts (id, user_id, lesson_id, total, correct, secs, retry, sections, answers, created_at)
  values (v_id, v_uid, v_lesson, v_total, v_correct,
          least(greatest(coalesce((p->>'secs')::int, 0), 0), 86400),
          coalesce((p->>'retry')::boolean, false),
          case when jsonb_typeof(p->'sections') = 'object' then p->'sections' else '{}'::jsonb end,
          v_ans,
          coalesce(least((p->>'at')::timestamptz, now()), now()))
  on conflict (id) do nothing;
  get diagnostics v_ins = row_count;
  if v_ins = 0 then return false; end if;   -- محاولة مسجّلة مسبقاً: لا تُحتسب مرتين

  insert into public.question_stats as s (user_id, lesson_id, gid, seen, wrong, last_ok, last_var, last_at)
  select v_uid, v_lesson, x.a->>'g', 1,
         case when (x.a->>'ok')::boolean then 0 else 1 end,
         (x.a->>'ok')::boolean, coalesce((x.a->>'v')::int, 0), now()
    from (select distinct on (a->>'g') a from jsonb_array_elements(v_ans) a order by a->>'g') x
  on conflict (user_id, lesson_id, gid) do update
    set seen = s.seen + 1, wrong = s.wrong + excluded.wrong,
        last_ok = excluded.last_ok, last_var = excluded.last_var, last_at = excluded.last_at;
  return true;
end;
$function$;
revoke all on function public.record_quiz(jsonb) from public, anon;
grant execute on function public.record_quiz(jsonb) to authenticated;

-- ---------- 5) import_lesson: يقبل schema 2 و 3 ----------
create or replace function public.import_lesson(p jsonb, p_book text default null::text, p_new_access text default null::text)
 returns text
 language plpgsql
 set search_path to ''
as $function$
declare
  v_grade   text;
  v_code    text := lower(coalesce(p_book, p->>'book'));
  v_subject text;
  v_stream  text;
  v_book    text;
  v_raw     numeric;
  v_no      int;
  v_type    text;
  v_id      text;
  v_kind    text;
  v_n       int;
  v_label   text;
  v_short   text;
  v_file_access text;
  v_btitle text; v_btitle_ar text;
  v_ns int; v_nq int; v_nw int; v_nk int;
  v_nvar int; v_dup text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'الملف ليس كائن JSON'; end if;
  if p ? 'schema' and p->>'schema' not in ('2', '3') then raise exception 'نسخة صيغة الملف (schema) غير مدعومة: %', p->>'schema'; end if;
  if p->>'grade' is null or p->>'unit' is null or coalesce(p->>'title', '') = '' then
    raise exception 'الحقول grade و unit و title مطلوبة';
  end if;
  if v_code is null then raise exception 'حدد الكتاب: book = sb أو wb'; end if;
  if v_code !~ '^[a-z]{2,4}$' then raise exception 'رمز الكتاب يجب أن يكون 2 إلى 4 أحرف إنكليزية (مثل sb)'; end if;

  v_file_access := case when p ? 'access' then p->>'access'
                        when coalesce((p->>'free')::boolean, false) then 'open' else null end;
  if v_file_access is not null and v_file_access not in ('open', 'members', 'closed') then
    raise exception 'access يجب أن تكون open أو members أو closed';
  end if;
  if p_new_access is not null and p_new_access not in ('open', 'members', 'closed') then
    raise exception 'نوع القفل غير صالح: %', p_new_access;
  end if;

  v_raw  := (p->>'unit')::numeric;
  v_type := lower(nullif(p->>'type', ''));
  if v_type is null then
    if v_raw = trunc(v_raw) then
      v_type := 'u';
    elsif v_raw - trunc(v_raw) = 0.5 then
      v_type := 'r';
    else
      raise exception 'unit غير صالح: %. اكتب رقم الوحدة (عدداً صحيحاً) مع type', v_raw;
    end if;
  elsif v_type not in ('u', 'f', 's', 'r') then
    raise exception 'type يجب أن يكون u أو f أو s أو r';
  end if;
  v_no := floor(v_raw)::int;
  if v_no < 1 or v_no > 99 then raise exception 'رقم الوحدة غير صالح: %', v_raw; end if;

  v_subject := lower(coalesce(nullif(p->>'subject', ''), 'english'));
  v_stream  := nullif(p->>'stream', '');

  select id into v_grade from public.grades
   where subject = v_subject and number = (p->>'grade')::int and stream is not distinct from v_stream;
  if v_grade is null then
    raise exception 'لا يوجد صف بهذه البيانات (المادة %، الصف %، الفرع %). أضِف الصف أولاً من «الصفوف والكتب» في إدارة الدروس.',
      v_subject, p->>'grade', coalesce(v_stream, 'لا يوجد');
  end if;

  select id into v_book from public.books where grade = v_grade and code = v_code;
  if v_book is null then
    v_book := v_grade || '-' || v_code;
    v_btitle    := case v_code when 'sb' then 'Student’s Book' when 'wb' then 'Workbook' else upper(v_code) end;
    v_btitle_ar := case v_code when 'sb' then 'كتاب الطالب' when 'wb' then 'كتاب النشاط' else 'كتاب ' || upper(v_code) end;
    insert into public.books (id, grade, code, title, title_ar, subtitle, list_title, sort_order)
    values (v_book, v_grade, v_code, v_btitle, v_btitle_ar, v_btitle_ar, 'الدروس',
            case v_code when 'sb' then 1 when 'wb' then 2
                        else 10 + (select count(*) from public.books b where b.grade = v_grade) end);
  end if;

  if jsonb_typeof(p->'sentences') <> 'array' or jsonb_array_length(p->'sentences') = 0 then
    raise exception 'sentences مطلوبة ويجب أن تكون قائمة غير فارغة';
  end if;
  if jsonb_typeof(p->'questions') <> 'array' then raise exception 'questions يجب أن تكون قائمة'; end if;

  -- تحقق من بنك الأسئلة (مجموعات بعدة صيغ، أو أسئلة مسطّحة بالصيغة القديمة)
  if exists (select 1 from jsonb_array_elements(p->'questions') q
              where jsonb_typeof(q) <> 'object'
                 or (q ? 'variants' and (jsonb_typeof(q->'variants') <> 'array' or jsonb_array_length(q->'variants') = 0))) then
    raise exception 'كل عنصر في questions يجب أن يكون كائناً، و variants قائمة غير فارغة';
  end if;
  select coalesce(sum(case when jsonb_typeof(q->'variants') = 'array' then jsonb_array_length(q->'variants') else 1 end), 0)::int
    into v_nvar from jsonb_array_elements(p->'questions') q;
  if v_nvar > 500 then raise exception 'عدد الأسئلة (الصيغ) كبير جداً (الحد 500)'; end if;
  select t.g into v_dup
    from (select coalesce(nullif(e.q->>'id', ''), 'q' || e.ord) as g
            from jsonb_array_elements(p->'questions') with ordinality as e(q, ord)) t
   group by t.g having count(*) > 1 limit 1;
  if v_dup is not null then raise exception 'معرّف مجموعة مكرر: %', v_dup; end if;
  if exists (select 1 from jsonb_array_elements(p->'questions') with ordinality as e(q, ord)
              where coalesce(nullif(e.q->>'id', ''), 'q' || e.ord) !~ '^[A-Za-z0-9_.:-]{1,40}$') then
    raise exception 'معرّف المجموعة (id) يجب أن يكون حروفاً إنكليزية وأرقاماً و _ - . : وبحد أقصى 40 حرفاً';
  end if;
  if p ? 'keywords' and jsonb_typeof(p->'keywords') <> 'array' then raise exception 'keywords يجب أن تكون قائمة'; end if;
  if jsonb_array_length(coalesce(p->'keywords', '[]'::jsonb)) > 100 then
    raise exception 'عدد الكلمات المفتاحية كبير جداً (الحد 100)';
  end if;

  v_kind := case v_type when 'u' then 'unit' when 'f' then 'focus' when 's' then 'stories'
                        else case when v_code = 'wb' then 'test' else 'review' end end;
  v_id   := v_book || '-' || v_no || case when v_type = 'u' then '' else v_type end;

  select count(*) + 1 into v_n from public.lessons x
   where x.book_id = v_book and x.type = 'r' and x.unit < v_no and x.id <> v_id;
  v_label := coalesce(nullif(p->>'label', ''), case v_type
      when 'u' then 'Unit ' || v_no
      when 'f' then 'Focus on'
      when 's' then 'Stories Around the World'
      else case when v_code = 'wb'
                then 'Progress Test (' || case v_n when 1 then 'I' when 2 then 'II' else v_n::text end || ')'
                else 'Review ' || v_n end end);
  v_short := coalesce(nullif(p->>'short', ''), case v_type
      when 'u' then v_no::text
      when 'f' then 'F' || v_no
      when 's' then 'S' || v_no
      else case when v_code = 'wb' then 'P' else 'R' end || v_n end);

  insert into public.lessons (id, grade, book_id, unit, type, kind, label, short, title, title_ar, published, access)
  values (v_id, v_grade, v_book, v_no, v_type, v_kind, v_label, v_short, p->>'title',
          coalesce(p->>'titleAr', ''), true, coalesce(v_file_access, p_new_access, 'members'))
  on conflict (id) do update set
    grade = excluded.grade, book_id = excluded.book_id, unit = excluded.unit, type = excluded.type, kind = excluded.kind,
    label = excluded.label, short = excluded.short, title = excluded.title, title_ar = excluded.title_ar,
    access = coalesce(v_file_access, public.lessons.access);

  update public.lessons l
     set short = (case when l.kind = 'test' then 'P' else 'R' end) || r.n
    from (select x.id, row_number() over (order by x.unit) as n
            from public.lessons x where x.book_id = v_book and x.type = 'r') r
   where l.id = r.id
     and l.short is distinct from (case when l.kind = 'test' then 'P' else 'R' end) || r.n;

  delete from public.sentences where lesson_id = v_id;
  insert into public.sentences (lesson_id, pos, en, ar, para, kind)
  select v_id, (e.ord - 1)::int, e.s->>0, e.s->>1, (e.s->>2)::int, nullif(e.s->>3, '')
  from jsonb_array_elements(p->'sentences') with ordinality as e(s, ord);
  get diagnostics v_ns = row_count;

  -- الأسئلة: كل عنصر إما مجموعة (variants) أو سؤال مسطّح قديم (يصير مجموعة بصيغة واحدة)
  delete from public.questions where lesson_id = v_id;
  insert into public.questions (lesson_id, pos, gid, var, cat, ref, question, is_tf, options, answer, explanation, qa, oa)
  select v_id, (row_number() over (order by x.gord, x.vord) - 1)::int, x.gid, (x.vord - 1)::int, x.cat, x.ref,
         x.v->>'q', x.tf, case when x.tf then null else x.v->'o' end, (x.v->>'a')::int, coalesce(x.v->>'e', ''),
         nullif(x.v->>'qa', ''),
         case when x.tf then null when jsonb_typeof(x.v->'oa') = 'array' then x.v->'oa' else null end
  from (
    select e.ord as gord, w.ord as vord,
           coalesce(nullif(e.q->>'id', ''), 'q' || e.ord) as gid,
           coalesce(nullif(e.q->>'cat', ''), 'comp') as cat,
           case when jsonb_typeof(e.q->'ref') = 'array' then e.q->'ref' else '[]'::jsonb end as ref,
           w.v as v,
           ((w.v ? 'tf') or coalesce(w.v->>'type', '') = 'tf') as tf
      from jsonb_array_elements(p->'questions') with ordinality as e(q, ord)
     cross join lateral jsonb_array_elements(case when e.q ? 'variants' then e.q->'variants' else jsonb_build_array(e.q) end)
                 with ordinality as w(v, ord)
  ) x;
  get diagnostics v_nq = row_count;

  delete from public.lesson_words where lesson_id = v_id;
  insert into public.lesson_words (lesson_id, word, meaning)
  select v_id, w.key, w.value
  from jsonb_each_text(coalesce(p->'words', '{}'::jsonb)) w
  where btrim(w.key) <> '' and btrim(w.value) <> ''
  on conflict do nothing;
  get diagnostics v_nw = row_count;

  delete from public.lesson_keywords where lesson_id = v_id;
  insert into public.lesson_keywords (lesson_id, word, def_en, meaning_ar, pos)
  select v_id, btrim(k.v->>'w'), btrim(k.v->>'d'), coalesce(btrim(k.v->>'a'), ''), (k.ord - 1)::int
  from jsonb_array_elements(coalesce(p->'keywords', '[]'::jsonb)) with ordinality as k(v, ord)
  where btrim(coalesce(k.v->>'w', '')) <> '' and btrim(coalesce(k.v->>'d', '')) <> ''
  on conflict do nothing;
  get diagnostics v_nk = row_count;

  return v_id || ': ' || v_ns || ' جملة، ' || v_nq || ' سؤالاً، ' || v_nw || ' كلمة، ' || v_nk || ' كلمة مفتاحية';
end;
$function$;

-- ---------- 6) teacher_import_lesson: حد المجموعات 500 (حد الصيغ والكلمات داخل import_lesson) ----------
create or replace function public.teacher_import_lesson(p jsonb, p_access text default null::text)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  perform public.assert_teacher();
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'الملف ليس كائن JSON'; end if;
  if pg_column_size(p) > 3000000 then raise exception 'الملف كبير جداً (الحد 3 ميغابايت)'; end if;
  if jsonb_typeof(p->'sentences') = 'array' and jsonb_array_length(p->'sentences') > 600 then
    raise exception 'عدد الجمل كبير جداً (الحد 600)';
  end if;
  if jsonb_typeof(p->'questions') = 'array' and jsonb_array_length(p->'questions') > 500 then
    raise exception 'عدد الأسئلة كبير جداً (الحد 500)';
  end if;
  -- القفل يُحدَّد بالمعامل p_access (للدروس الجديدة فقط) أو بأداة القفل، وليس من داخل الملف
  return public.import_lesson(p - 'free' - 'access', null, p_access);
end;
$function$;

-- ---------- 7) get_lessons_by_ids: Q القديمة كما هي، وحقول جديدة QB (البنك) و K (الكلمات المفتاحية) ----------
create or replace function public.get_lessons_by_ids(p_ids text[])
 returns jsonb
 language sql
 stable
 set search_path to ''
as $function$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', l.id, 'book', l.book_id, 'unit', l.unit, 'type', l.type, 'kind', l.kind, 'label', l.label, 'short', l.short,
      't', l.title, 'a', l.title_ar, 'access', l.access, 'rev', l.rev, 'free', (l.access = 'open'),
      'locked', not exists (select 1 from public.sentences s where s.lesson_id = l.id),
      'SS', coalesce((
        select jsonb_agg(
          case when s.kind is null then jsonb_build_array(s.en, s.ar, s.para)
               else jsonb_build_array(s.en, s.ar, s.para, s.kind) end order by s.pos)
        from public.sentences s where s.lesson_id = l.id), '[]'::jsonb),
      -- Q: للنسخة الحالية من التطبيق: أول صيغة من كل مجموعة فهم نص (لا تتغير للدروس القديمة)
      'Q', coalesce((
        select jsonb_agg(
          case when q.is_tf then jsonb_build_object('q', q.question, 'tf', 1, 'a', q.answer, 'e', q.explanation)
               else jsonb_build_object('q', q.question, 'o', q.options, 'a', q.answer, 'e', q.explanation) end
          order by q.pos)
        from public.questions q where q.lesson_id = l.id and q.cat = 'comp' and q.var = 0), '[]'::jsonb),
      -- QB: البنك الكامل مجموعات بصيغها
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
  where l.published and l.id = any(p_ids) and cardinality(p_ids) <= 500;
$function$;

-- ---------- 8) teacher_export_lesson: schema 3 فقط للدروس التي فيها بنك/كلمات مفتاحية، وغيرها كما كان (schema 2) ----------
create or replace function public.teacher_export_lesson(p_id text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare r jsonb; v_bank boolean;
begin
  perform public.assert_teacher();
  select jsonb_build_object(
           'schema', 2, 'subject', g.subject, 'grade', g.number, 'stream', g.stream,
           'book', b.code,
           'unit', case l.type when 'u' then l.unit when 'r' then l.unit + 0.5 when 'f' then l.unit + 0.1 else l.unit + 0.2 end,
           'type', l.type, 'label', l.label, 'title', l.title, 'titleAr', l.title_ar,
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
    join public.books b on b.id = l.book_id
    join public.grades g on g.id = l.grade
   where l.id = p_id;
  if r is null then raise exception 'الدرس غير موجود: %', p_id; end if;

  select exists (select 1 from public.questions q
                  where q.lesson_id = p_id and (q.var > 0 or q.cat <> 'comp' or q.qa is not null or q.oa is not null))
      or exists (select 1 from public.lesson_keywords k where k.lesson_id = p_id)
    into v_bank;
  if v_bank then
    r := r || jsonb_build_object(
      'schema', 3,
      'questions', coalesce((
        select jsonb_agg(jsonb_build_object('id', g.gid, 'cat', g.cat, 'ref', g.ref, 'variants', g.vs) order by g.p)
        from (
          select q.gid, q.cat, q.ref, min(q.pos) as p,
                 jsonb_agg(jsonb_strip_nulls(
                   case when q.is_tf
                        then jsonb_build_object('q', q.question, 'tf', 1, 'a', q.answer, 'e', q.explanation, 'qa', q.qa)
                        else jsonb_build_object('q', q.question, 'o', q.options, 'a', q.answer, 'e', q.explanation,
                                                'qa', q.qa, 'oa', q.oa) end) order by q.var) as vs
            from public.questions q where q.lesson_id = p_id
           group by q.gid, q.cat, q.ref) g), '[]'::jsonb),
      'keywords', coalesce((
        select jsonb_agg(jsonb_build_object('w', k.word, 'd', k.def_en, 'a', k.meaning_ar) order by k.pos)
        from public.lesson_keywords k where k.lesson_id = p_id), '[]'::jsonb));
  end if;
  return r;
end;
$function$;

commit;
