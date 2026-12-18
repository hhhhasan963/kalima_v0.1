# قاعدة بيانات كلمة (Supabase): ما تحقّقنا منه فعلاً

> مصدر هذه الصفحة: استعلامات فحص نُفّذت على قاعدة المشروع الفعلية (نوفمبر 2026). الجداول والدوال والسياسات **موجودة أصلاً** في Supabase ولا ملف SQL لإنشائها داخل المشروع.
> لا تنشئ ملف SQL جديداً لإضافة صفوف أو كتب: الدوال الجاهزة أدناه تكفي.

## الجداول المهمة
| الجدول | أعمدة مهمة |
|---|---|
| `grades` | `id` (نص) · `title_ar` · `subject` (افتراضي `english`) · `number` · `stream` (اختياري) · `access` (`open` / `members` / `closed`) · `sort_order`. لا يوجد عمود `available`. فريد على (`subject`, `number`, `stream`) |
| `books` | `id` · `grade` (يشير إلى `grades.id`، حذف تسلسلي) · `code` (2 إلى 4 حروف) · `title` · `title_ar` · `subtitle` · `list_title` · `sort_order`. فريد على (`grade`, `code`) |
| `lessons` | `id` · `grade` · `book_id` · `access` · `published` · `unit` (**عدد صحيح** = رقم الوحدة التي يتبعها الدرس) · `type` (`u` درس وحدة · `f` Focus on · `s` Stories Around the World · `r` مراجعة/اختبار تقدّم) · `kind` (`unit` / `focus` / `stories` / `review` / `test`) · `label` · `short` · `rev`. فريد على (`book_id`, `unit`, `type`) |
| `teachers` | `user_id` · `note` · `created_at` |
| `progress` | `user_id` + حالة الطالب |

**معرّف الدرس** (تبنيه `import_lesson`): `g9-sb-6` درس الوحدة · `g9-sb-6f` Focus on · `g9-sb-6s` Stories · `g9-sb-6r` مراجعة/اختبار تقدّم. الترتيب داخل الكتاب: الوحدة ثم `u` ثم `f` ثم `s` ثم `r` في كل دوال القراءة. الرمز القصير `short`: `6` · `F6` · `S6` · `R1/R2` (كتاب الطالب) · `P1/P2` (كتاب النشاط) بحسب ترتيب المراجعة في الكتاب.

معرّف الصف تبنيه الدالة `teacher_save_grade`: `g9` للإنكليزية بلا فرع، وغير ذلك `english-g11-science`. معرّف الكتاب: `<معرّف الصف>-<الرمز>` مثل `g9-sb`.

**معاينة كل الدروس:** `teacher-preview.sql` يضيف `teacher_preview_manifest(p_grade)` و`teacher_preview_lessons(p_ids)` (للمعلمين فقط، تشمل غير المنشور).

## دوال المعلم (كلها `security definer`، تستدعي `assert_teacher()`، ولا يستطيع تنفيذها الزائر)
| الدالة | المعاملات (`p` كائن JSON) | ملاحظة |
|---|---|---|
| `teacher_save_grade(p)` | بلا `id` = **إضافة**: `subject` · `number` · `stream` · `title` · `access` · ومع `id` = تعديل الاسم والقفل فقط | رقم الصف 1 إلى 13، والاسم حتى 60 حرفاً |
| `teacher_save_book(p)` | `grade` · `code` · `title` · `titleAr` · `subtitle` · `listTitle` | **إن كان الكتاب موجوداً يُحدَّث ولا يُرفض**، فالواجهة تمنع التكرار قبل الإرسال |
| `teacher_set_grade_access(p_id, p_access)` | قفل صف | |
| `teacher_set_access(p_id, p_access)` | قفل درس | |
| `teacher_set_published(p_id, p_published)` | نشر/إخفاء درس | |
| `teacher_import_lesson(p, p_access)` | رفع درس. `p` فيه `unit` (عدد صحيح) و`type` (`u` الافتراضي إن غاب مع unit صحيح) | الصيغة القديمة `unit` = `6.5` بلا `type` تُقرأ مراجعة بعد الوحدة 6 (`6r`) |
| `teacher_list_lessons(p_book)` | قائمة الدروس مرتبة، وفيها `type` | |
| `teacher_export_lesson(p_id)` | درس كامل بصيغة الملف، وفيه `type` | `unit` يُعاد لغير درس الوحدة بصيغة قديمة (مراجعة `x.5` · Focus on `x.1` · Stories `x.2`) لحماية التطبيقات القديمة من استبدال درس الوحدة عند التعديل؛ التطبيق الجديد يحوّله إلى رقم صحيح + `type` |
| `teacher_delete_lesson(p_id)` · `teacher_list_structure()` | | |

## القراءة (للزائر وللمسجّل، بصلاحيات المستدعي فتنطبق عليها RLS)
`get_catalog()` · `get_manifest(p_grade)` · `get_lessons_by_ids(p_ids)` (يعيد `unit` و`type` و`kind` و`label` و`short`) · `get_lessons(p_grade)` · `get_dictionary()` (لم يعد التطبيق يستعملها: معاني الكلمات في حقل `words` داخل كل درس).
`get_catalog()` يعيد لكل صف: `id` · `title` · `access` · `available` · `order`، ولا يعيد `subject` ولا `number` ولا `stream`.

## سياسات الحماية (RLS) المفعّلة على الجداول التسعة
- **الزائر (`anon`)** يقرأ محتوى الدرس (`sentences` و`questions` و`lesson_words`) فقط إن كان الدرس منشوراً و`access = open` وصفّه `access = open`.
- **المسجّل** يقرأ ما كان منشوراً وليس `closed` في صف `open` أو `members`.
- `progress`: كل مستخدم يقرأ صفّه فقط ويكتبه ويحذفه. `teachers`: كل مستخدم يرى صفّه فقط.
- لا يملك أحد صلاحية كتابة مباشرة على الجداول غير `progress` للمسجّلين، وكل كتابة أخرى عبر دوال المعلم أعلاه.

## ترحيل أنواع الدروس (V0.14)
طُبّق على القاعدة (عمود `lessons.type` وتحديث الدوال)، وصُحّحت فيه الدالة `teacher_export_lesson` (كانت تقرأ `subject` و`stream` من `books` وهما في `grades`). حُذفت ملفات SQL من المشروع في V0.15 لأن القاعدة هي المرجع؛ تعريف أي دالة يُقرأ من Supabase ← Database ← Functions.

## قيود معروفة
- الصفوف ذات الفرع مدعومة في القاعدة: `import_lesson` تجد الصف بـ(المادة، الرقم، الفرع) وتبني معرّف الدرس من معرّف الكتاب، مثل `english-g11-science-sb-1`، فدروس الفرعين العلمي والأدبي **لا تتعارض**. يُكتب الفرع في اسم الملف ومحتواه: `G11-SCIENCE-SB-U1.json` مع `"stream": "science"`.
- التطبيق لا يحذف الصفوف ولا الكتب: احذفها من Table Editor (حذف الصف يحذف كتبه تسلسلياً).

## بنك الأسئلة (V0.23): `quiz-bank-v3.sql`
شُغِّل مرة واحدة في SQL Editor. كله إضافي ولا يغيّر الدروس الحالية:
- **`questions`:** أعمدة جديدة `gid` (معرّف المجموعة) و`var` (رقم الصيغة) و`cat` (`comp`/`vocab`) و`ref` و`qa` (ترجمة السؤال) و`oa` (ترجمة الخيارات). الأسئلة القديمة أخذت `gid = q<pos+1>`.
- **`lesson_keywords`:** الكلمات المفتاحية (قراءة بنفس سياسات `lesson_words`).
- **`quiz_attempts`** و**`question_stats`:** سجل المحاولات وإحصاء كل سؤال لكل طالب. للطالب قراءة صفوفه فقط، والكتابة الوحيدة عبر الدالة `record_quiz(p jsonb)` (`security definer`، تتجاهل المحاولة المكررة بمعرّفها).
- **الدوال:** `import_lesson` (تقبل schema 2 و3، وتبني المجموعات والكلمات المفتاحية، وحد 500 صيغة)، و`teacher_import_lesson` (حد 500 مجموعة)، و`get_lessons_by_ids` (تضيف `QB` و`K`، و`Q` القديمة = أول صيغة من كل مجموعة فهم نص)، و`teacher_export_lesson` (تصدّر schema 3 للدروس التي فيها بنك، وغيرها schema 2).

## إحصاءات الطلاب (V0.25): `teacher-quiz-stats.sql`
دالتان للمعلمين فقط (`assert_teacher`) تجمّعان `quiz_attempts` دون كشف أي طالب:
- **`teacher_quiz_overview(p_days)`:** عدد المحاولات والطلاب ومتوسط الدقة، والمحاولات اليومية لآخر 14 يوماً، وملخّص كل درس. `p_days = null` للفترة كلها.
- **`teacher_quiz_lesson(p_lesson, p_days)`:** تفاصيل درس: نتيجة كل قسم، والأسئلة (المجموعات) مرتبة بنسبة الخطأ مع عدد الإجابات وعدد الطلاب (حتى 300 سؤال).
- تُستثنى محاولات «إعادة المحاولة» (`retry = true`).

## إدارة المستخدمين وتقدّم الطلاب (V0.34): `teacher-users.sql`
أربع دوال للمعلمين فقط (`assert_teacher`)، تُشغَّل مرة واحدة في SQL Editor بعد الملفين السابقين:
- **`teacher_list_users()`:** كل المستخدمين: البريد والاسم والدور ونقاطهم ودروسهم المنجزة ومحاولاتهم ومتوسطهم وآخر نشاط (حتى 2000).
- **`teacher_set_teacher(p_user, p_on)`:** منح صلاحية معلم أو سحبها. لا تسحب صلاحية نفسك ولا آخر معلم.
- **`teacher_delete_user(p_user)`:** حذف حساب وتقدّمه ومحاولاته وإحصاءاته نهائياً. لا يحذف نفسه ولا معلماً (اسحب صلاحيته أولاً).
- **`teacher_student_overview(p_user)`:** تقدّم طالب: دروسه (محاولات ومتوسط وأفضل نتيجة وآخر محاولة) وآخر 15 محاولة.
المعاينة (زائر/طالب) لا تستدعي أياً منها ولا تكتب إلى القاعدة.
