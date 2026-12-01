# قاعدة بيانات كلمة (Supabase): ما تحقّقنا منه فعلاً

> مصدر هذه الصفحة: استعلامات فحص نُفّذت على قاعدة المشروع الفعلية (نوفمبر 2026). الجداول والدوال والسياسات **موجودة أصلاً** في Supabase ولا ملف SQL لإنشائها داخل المشروع.
> لا تنشئ ملف SQL جديداً لإضافة صفوف أو كتب: الدوال الجاهزة أدناه تكفي.

## الجداول المهمة
| الجدول | أعمدة مهمة |
|---|---|
| `grades` | `id` (نص) · `title_ar` · `subject` (افتراضي `english`) · `number` · `stream` (اختياري) · `access` (`open` / `members` / `closed`) · `sort_order`. لا يوجد عمود `available`. فريد على (`subject`, `number`, `stream`) |
| `books` | `id` · `grade` (يشير إلى `grades.id`، حذف تسلسلي) · `code` (2 إلى 4 حروف) · `title` · `title_ar` · `subtitle` · `list_title` · `sort_order`. فريد على (`grade`, `code`) |
| `lessons` | `id` · `grade` · `book_id` · `access` · `published` … |
| `teachers` | `user_id` · `note` · `created_at` |
| `progress` | `user_id` + حالة الطالب |

معرّف الصف تبنيه الدالة `teacher_save_grade`: `g9` للإنكليزية بلا فرع، وغير ذلك `english-g11-science`. معرّف الكتاب: `<معرّف الصف>-<الرمز>` مثل `g9-sb`.

## دوال المعلم (كلها `security definer`، تستدعي `assert_teacher()`، ولا يستطيع تنفيذها الزائر)
| الدالة | المعاملات (`p` كائن JSON) | ملاحظة |
|---|---|---|
| `teacher_save_grade(p)` | بلا `id` = **إضافة**: `subject` · `number` · `stream` · `title` · `access` · ومع `id` = تعديل الاسم والقفل فقط | رقم الصف 1 إلى 13، والاسم حتى 60 حرفاً |
| `teacher_save_book(p)` | `grade` · `code` · `title` · `titleAr` · `subtitle` · `listTitle` | **إن كان الكتاب موجوداً يُحدَّث ولا يُرفض**، فالواجهة تمنع التكرار قبل الإرسال |
| `teacher_set_grade_access(p_id, p_access)` | قفل صف | |
| `teacher_set_access(p_id, p_access)` | قفل درس | |
| `teacher_set_published(p_id, p_published)` | نشر/إخفاء درس | |
| `teacher_import_lesson(p, p_access)` | رفع درس | |
| `teacher_list_lessons(p_book)` · `teacher_export_lesson(p_id)` · `teacher_delete_lesson(p_id)` · `teacher_list_structure()` | | |

## القراءة (للزائر وللمسجّل، بصلاحيات المستدعي فتنطبق عليها RLS)
`get_catalog()` · `get_manifest(p_grade)` · `get_lessons_by_ids(p_ids)` · `get_lessons(p_grade)` · `get_dictionary()`.
`get_catalog()` يعيد لكل صف: `id` · `title` · `access` · `available` · `order`، ولا يعيد `subject` ولا `number` ولا `stream`.

## سياسات الحماية (RLS) المفعّلة على الجداول التسعة
- **الزائر (`anon`)** يقرأ محتوى الدرس (`sentences` و`questions` و`lesson_words`) فقط إن كان الدرس منشوراً و`access = open` وصفّه `access = open`.
- **المسجّل** يقرأ ما كان منشوراً وليس `closed` في صف `open` أو `members`.
- `progress`: كل مستخدم يقرأ صفّه فقط ويكتبه ويحذفه. `teachers`: كل مستخدم يرى صفّه فقط.
- لا يملك أحد صلاحية كتابة مباشرة على الجداول غير `progress` للمسجّلين، وكل كتابة أخرى عبر دوال المعلم أعلاه.

## قيود معروفة
- الصفوف ذات الفرع مدعومة في القاعدة: `import_lesson` تجد الصف بـ(المادة، الرقم، الفرع) وتبني معرّف الدرس من معرّف الكتاب، مثل `english-g11-science-sb-1`، فدروس الفرعين العلمي والأدبي **لا تتعارض**. يُكتب الفرع في اسم الملف ومحتواه: `G11-SCIENCE-SB-U1.json` مع `"stream": "science"`.
- التطبيق لا يحذف الصفوف ولا الكتب: احذفها من Table Editor (حذف الصف يحذف كتبه تسلسلياً).

## سجل التعديلات المطبّقة على القاعدة (`supabase/migrations/`)
| الملف | ما فعله |
|---|---|
| `001_fix_teacher_export_lesson.sql` | إصلاح `teacher_export_lesson` (زر «⬇ تحميل» وصفحة «تعديل الدرس»). كانت تقرأ `b.subject` و`b.stream` من جدول `books` وهما غير موجودين فيه (موجودان في `grades`)، فتفشل دائماً بالرسالة `column b.subject does not exist`. صارت تقرأ المادة والرقم والفرع من `grades`. طُبّق على مشروع Supabase (kalima) وجُرّب: تصدير كل الدروس الـ28، ودورة تصدير ثم استيراد تحفظ المحتوى والقفل والنشر كما هي. |
