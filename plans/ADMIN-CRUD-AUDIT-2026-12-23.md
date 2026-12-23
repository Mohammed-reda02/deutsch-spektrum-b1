# Admin CRUD Source Audit — B1

- Branch: `V8-audit` only.
- Date: 2026-12-23.
- Method: static inspection of `index.html` and `assets/app-core.js`.
- Scope: existing Admin Page controls, local persistence, GitHub write path, and implications for per-lesson files.
- No application code or educational data was changed during this audit.

## 1. Existing Admin Page capabilities to preserve

The current Admin Page is a unified content editor. Its add-content selector exposes:
- Complete chapter import (JSON/text).
- Grammar rules.
- Redemittel / structures.
- Dialogues.
- Shortcuts / learning hacks.
- Dictionary additions.
- Lesetexte JSON import.

The current UI also includes:
- Single-question creation.
- Bulk question import from JSON or structured text, including answer-key parsing.
- Single/multiple question deletion.
- Content deletion by type and target chapter.
- Inline lesson HTML editing.
- Local save and explicit GitHub save.
- Download of an updated standalone HTML snapshot and reset-to-default behavior.

These are existing product capabilities, not optional legacy features. The refactor must keep them working through the same Admin Page.

## 2. Confirmed architectural constraints in the current implementation

### 2.1 Lesson selection is hard-coded in markup

The add-content target selector contains a fixed set of chapter options in `index.html` (observed through k11 in the target selector). The complete-chapter slot selector is separately hard-coded to Kapitel 1–12. This conflicts with the approved dynamic index model.

Required change later:
- Populate all target selectors from the loaded lesson index at runtime.
- Derive new lesson IDs/paths from the index and validated ID-generation rules.
- Do not assume 12 lessons, k1…k12, or any fixed number.

### 2.2 Admin edits an in-memory aggregate model

The existing runtime uses `bookData`, `quizBank`, and `shortcutsBank`. Admin operations mutate these structures and then call persistence helpers:
- `saveBookData()` writes the full `bookData` array to LocalStorage.
- `saveQuizBank()` writes the full `quizBank` object to LocalStorage.
- `saveShortcutsBank()` writes the shortcuts aggregate to LocalStorage.

This compatibility model can remain as an in-memory adapter if useful, but it must no longer dictate the physical GitHub storage layout.

### 2.3 Current GitHub save path is aggregate/legacy-layout aware

The existing `GH_SYNC.pushChanges()` compares the in-memory aggregates with `GH_META.originals` and queues writes to the detected legacy paths:
- A single book array path such as `data/book/Kapitel.json`, or legacy one-file-per-chapter paths.
- A single quiz aggregate path such as `data/quiz/Fragen.json`, or legacy per-chapter quiz paths.
- Existing dictionary and shortcuts paths.

It does not yet implement the approved `data/book/index.json` manifest plus independent lesson files and per-lesson question files. It must be redesigned to serialize only changed lesson/question files and update the index atomically/safely.

### 2.4 Question creation/import already has a lesson target

Single and bulk question flows read the selected chapter ID and mutate `quizBank[chId]`. JSON imports may also specify a lesson ID/code, and multi-key objects can distribute questions across multiple lessons. During migration:
- Validate imported target IDs against the dynamic index.
- Preserve the current JSON/text import and answer-key parsing behavior.
- Route each imported bank to its own lesson question file.
- Do not let an imported unknown ID silently create an orphan lesson bank.

### 2.5 Delete and edit flows need relationship-aware routing

The current delete UI can remove a complete chapter (including rules/questions/shortcuts) or individual content types. Under the new model, deletion must:
- Remove only the selected lesson's own files and index entry when deleting a lesson.
- Remove only the selected item's relationship when it is shared across lessons/rules.
- Preserve global shortcuts/dictionary entries and any item still linked elsewhere.
- Update lesson/question files and index consistently, without partial dangling references.

## 3. Required migration design for Admin

1. Load the lesson index as the canonical source for all lesson dropdowns and ordering.
2. Keep the existing Admin Page and all current content-type panes.
3. Add a storage adapter that maps each existing UI operation to its correct independent data file.
4. For an existing lesson, write only that lesson file and/or its questions file, plus any shared source file actually changed.
5. For a new lesson, create a new lesson JSON and question JSON, then update the index; validate IDs and paths before any write.
6. For reorder-only changes, update index order only; do not rewrite all lesson content.
7. For delete, stage file deletions and index update as one verified Git commit/tree operation, with preflight checks and rollback-safe failure behavior.
8. Keep LocalStorage as a cache/draft layer if needed, but distinguish unsaved drafts from successfully committed GitHub data.
9. Preserve the existing explicit branch guard: writes must remain restricted to the authorized non-main branch. No merge or deployment is part of this audit.
10. Update standalone HTML export/reset semantics deliberately; do not silently remove these controls during refactoring.

## 4. Verification still required before implementation

Static inspection is not proof of runtime behavior. Before changing the Admin code:
- Trace every add/edit/delete/reorder handler and its exact call chain in each level.
- Trace dictionary-manager and Lesetexte write integrations to avoid conflicting writes.
- Identify every selector populated dynamically versus hard-coded in HTML/JS.
- Build a mapping table from each content type to its canonical file and relationship rules.
- Test add/edit/delete/import/reorder in a browser on the authorized branch.
- Test a lesson count above 12 and a lesson ID not matching the `k<number>` pattern.
- Verify B1 test fixture content is byte-for-byte preserved during any future migration.

## 5. Level-specific note

B1 has its own level-specific index navigation (`openChapterFromB1Index`). Its current question bank remains intentional test data; do not normalize or repair it during this work.

## 6. Status

- [x] Static Admin structure and persistence pattern inspected.
- [x] Hard-coded lesson selector constraints identified.
- [x] Legacy aggregate write path identified.
- [ ] Full CRUD handler trace completed.
- [ ] Content-type-to-file mapping approved.
- [ ] Browser CRUD tests completed.
- [ ] No implementation or data migration has started.


## 7. توضيح مهم: إنشاء الدرس يجب أن يحدّث سجل الفهرس أيضًا

إنشاء ملف الدرس وملف الأسئلة وحدهما غير كافٍ. يجب أن ينشئ Admin أو يحدّث في العملية نفسها سجلًا مستقلًا للدرس داخل الفهرس المركزي الخفيف. هذا السجل هو النسخة التعريفية التي يعتمد عليها الموقع في عرض قائمة الدروس وترتيبها وبطاقاتها، دون تحميل ملفات المحتوى الكاملة.

الحد الأدنى من بيانات الفهرس المتفق عليها:
- `id` للربط الثابت.
- `code` لرمز الدرس، عند استخدامه.
- `titleDe` العنوان الألماني.
- `titleAr` العنوان العربي.
- أي metadata إضافية سبق اعتمادها لواجهة الفهرس في المستوى، دون اختراع حقول جديدة.
- مراجع ملفات المحتوى والأسئلة المستقلة.

قواعد المزامنة:
- عند إضافة درس: إنشاء ملف المحتوى + ملف الأسئلة + سجل الفهرس، وعدم إظهار نجاح الإضافة إذا لم تُحدّث العناصر الثلاثة.
- عند تعديل العنوان أو الرمز أو أي حقل فهرسة: تحديث نسخة الفهرس بالتزامن مع مصدر الدرس.
- عند تعديل محتوى داخلي لا يظهر في الفهرس: لا داعي لإعادة كتابة الفهرس.
- عند إعادة الترتيب: تعديل ترتيب سجل الفهرس فقط.
- عند الحذف: إزالة سجل الفهرس وروابطه مع ملفي الدرس والأسئلة بعد فحص المراجع.
- يجب أن تتم الكتابات في commit/tree واحد قدر الإمكان، مع تحقق يمنع وجود ملف يتيم أو سجل فهرس بلا ملف.

**تقسيم المسؤولية:** الفهرس مصدر الحقيقة لترتيب الدروس وبيانات العرض التعريفية؛ ملف الدرس مصدر الحقيقة للتفاصيل التعليمية. سجل الفهرس نسخة metadata مقصودة، وليس تكرارًا لكامل محتوى الدرس.

هذا التوضيح يحسم أي صياغة سابقة قد توحي بأن إضافة الدرس تعني فقط إنشاء ملف مستقل وتسجيل مساره في الفهرس.


## 8. نتيجة فحص إضافية لقوائم الدروس (تحقق مباشر من HTML)

في الملفات الثلاثة، قائمة `addTargetChapterSelect` تحتوي حاليًا خيارات ثابتة من `k1` إلى `k11` (11 خيارًا)، وليست مولدة من بيانات الدروس. كما أن واجهة Admin تحتوي تدفقات منفصلة ظاهرة عبر handlers مثل `openAddLessonModal` و`handleLessonFileUpload` و`submitAddContent` و`confirmDeleteContent`، بالإضافة إلى تدفقات الأسئلة والاختصارات والقاموس. لذلك يجب تتبع كل handler إلى عملية الحفظ الفعلية قبل ربطه بمخزن الملفات الجديد؛ لا يكفي تعديل dropdown وحده.

ملاحظة تصحيح: أي إشارة في هذا التقرير إلى قائمة ثابتة حتى k11 تخص قائمة اختيار المحتوى المستهدف التي تم فحصها مباشرة. لا تعتبرها وصفًا لكل قوائم Admin؛ يجب فحص كل select/slot selector على حدة في مرحلة تتبع handlers.

## 9. تحقق إضافي من عناصر واجهة Admin

بمراجعة HTML الفعلي على الفرع الحالي:
- `qModalChapterSelect` موجود كقائمة اختيار فارغة في الـ markup؛ أي إن خياراته لا تُكتب كقائمة ثابتة داخل HTML، ويجب تتبع جهة تعبئته وقت التشغيل قبل اعتمادها نهائيًا كمصدر ديناميكي.
- `addTargetChapterSelect` يحتوي خيارات مكتوبة يدويًا من `k1` إلى `k11` في HTML؛ لذلك يظل هذا الحقل عائقًا مؤكدًا أمام عدد الدروس المتغير.
- واجهة إضافة المحتوى تستدعي `handleLessonFileUpload(event)` و`submitAddContent()`، وواجهة الحذف تستدعي `confirmDeleteContent()`. هذه أسماء نقاط الدخول من الواجهة فقط؛ لم يُحسم بعد موضع تعريف كل handler وسلسلة الاستدعاءات الداخلية، لذلك لا نعتبر تتبع CRUD مكتملًا.
- دوال الحفظ المحلية التي تم التحقق منها في `assets/app-core.js` تكتب `bookData` و`quizBank` و`shortcutsBank` كبيانات مجمعة إلى LocalStorage. كما أن مسار GitHub الحالي ما زال يعتمد على `GH_SYNC.pushChanges()` مع قوائم الملفات الإضافية، وليس لدينا بعد دليل تنفيذ لمسار manifest + ملفات الدروس المستقلة.

**قرار التدقيق:** لا نبدأ تعديل handlers أو نقل البيانات قبل تحديد ملفات تعريف هذه الدوال وتتبع الإضافة والتعديل والحذف والأسئلة حتى نقطة الحفظ الفعلية، ثم إعداد خريطة لكل نوع محتوى إلى ملفه وعلاقاته. هذا يمنع تغيير الواجهة وحدها وترك التخزين القديم يعمل خلفها.

## 10. تتبّع مسار إضافة الدروس والحذف (تأكيد من كود الفرع)

تم تتبّع handlers في `assets/visit-counter.js` على `V8-audit`، مع مقارنة البنية في المواقع الثلاثة. النتائج المؤكدة:

### إضافة درس كامل
- `openAddLessonModal()` يجهّز نموذج الإضافة ويستدعي `refreshAddTargetSelectForType()`، ثم يختار رقم الدرس التالي باستخدام `Math.min(12, bookData.length + 1)`.
- `handleLessonFileUpload(event)` يقرأ الملف ويضع النص في textarea فقط؛ لا يحفظ ملفًا ولا يحدّث الفهرس.
- `submitAddContent()` يقرأ JSON أو النص المنظم، ويدعم payload من نوع `lesson` أو كائن الدرس، ويفصل بيانات القاموس الاختيارية.
- عند استيراد الدرس، يبني كائنًا يحتوي الحقول الحالية: `id`, `code`, `titleDe`, `titleAr`, `curriculumTopics`, `introAr`, `rules`, `dialogues`, `structures`، ثم يستبدل الدرس إذا وجد نفس ID أو يضيفه إلى `bookData`.
- أسئلة الدرس المضمنة تُحوّل إلى عناصر `q/options/correct/explain` داخل `quizBank[chapId]`. إذا لم تصل أسئلة وكان البنك لا يحتوي مفتاح الدرس، يُنشأ مصفوفة فارغة.
- بعد ذلك يُحفظ `bookData` و`quizBank` محليًا، وتُستورد بيانات القاموس المرفقة، ثم تُحدّث القوائم والعرض. لا يوجد في هذا المسار الحالي إنشاء ملف درس منفصل أو ملف أسئلة منفصل أو سجل manifest مركزي.
- يوجد حد ثابت إضافي: اختيار رقم الدرس التالي يتوقف عند 12، كما أن واجهة اختيار slot لها خيارات ثابتة. هذا يتعارض مع شرط عدد دروس غير محدود ويجب إزالته عند التنفيذ.

### اختيار الدرس المستهدف
- `refreshAddTargetSelectForType()` يعيد بناء خيارات الدروس من `bookData` وقت التشغيل؛ لذلك خيارات `addTargetChapterSelect` المكتوبة يدويًا في HTML ليست المصدر النهائي بعد تهيئة النموذج. مع ذلك، يجب إزالة الخيارات الثابتة من markup لتجنب الاعتماد المؤقت عليها.
- `refreshChapterSelectDropdowns()` يملأ `qModalChapterSelect` و`deleteChapterSelect` و`delQChapterSelect` من `bookData`، مع محاولة الاحتفاظ بالاختيار السابق.

### الحذف والعلاقات
- `confirmDeleteContent()` يحذف عنصر shortcut أو rule أو structure أو dialogue من التجميعات الحالية. حذف rule يحدّث روابط مواضع الاختصارات المرتبطة بها، ثم يحفظ بيانات الكتاب محليًا.
- `confirmDeleteFullChapter()` يحذف الدرس من `bookData`، ويحذف بنك أسئلته، وينظف روابط الاختصارات المرتبطة به ومواضعها، ويحذف بيانات HTML المخصصة، ويستدعي مدير القاموس لإزالة ارتباطات الدرس، ثم يحفظ التجميعات محليًا ويعيد بناء القوائم.
- حذف الأسئلة الفردية والمتعددة يغيّر `quizBank[chapterId]` ثم يستدعي حفظ بنك الأسئلة المحلي. يجب الحفاظ على هذا السلوك في التخزين الجديد.

### حدود ما تم تتبعه
- تتبّعنا مسار استيراد الدرس، واختيار الدرس، وحذف الدرس/العناصر والأسئلة إلى مواضع الحفظ المحلية.
- لم يُحسم بعد بالكامل مسار إضافة السؤال المفرد والاستيراد الجماعي من نافذة الاختبار، ولا كل فروع تعديل المحتوى والاختصارات متعددة الروابط؛ يلزم استكماله قبل تغيير الكود.
- لم يتم تعديل أي handlers أو بيانات تشغيلية في هذه المرحلة.

**متطلبات التنفيذ الناتجة:** جعل توليد رقم/ID الدرس مستقلًا عن حد 12؛ توليد سجل الفهرس المركزي وملفي الدرس والأسئلة ضمن عملية حفظ واحدة؛ مزامنة بيانات الفهرس عند تعديل العناوين/بيانات العرض؛ تحديث الترتيب في الفهرس؛ وعند الحذف إزالة سجل الفهرس وملفات الدرس والأسئلة وتنظيف العلاقات دون فقد الاختصارات العامة أو المرتبطة بدروس أخرى.

## 11. تتبّع نافذة الأسئلة والاستيراد الجماعي

تم التحقق من `assets/app-core.js`:
- `openQuizModal()` يستدعي `refreshChapterSelectDropdowns()` قبل فتح النافذة؛ وقائمة `qModalChapterSelect` تُبنى من `bookData` الحالية.
- `addSingleQuestionFromModal()` يقرأ الدرس المختار من القائمة، ويضيف السؤال إلى `quizBank[chId]` بصيغة `q`, `options`, `correct`, `explain`، ثم يستدعي `saveQuizBank()`.
- `parseAndImportBulkQuestions()` يدعم ثلاثة أشكال JSON: كائن يحوي `questions` مع `id/code` اختياريين لتحديد الدرس، مصفوفة أسئلة تُضاف للدرس المختار، وكائن مفاتيحه معرفات دروس وقيمه مصفوفات أسئلة لتوزيع الأسئلة على أكثر من درس. ويدعم كذلك الاستيراد النصي مع مفتاح إجابات منفصل أو علامات الإجابة داخل الخيارات.
- خيار `replaceExistingChapterQ` يستبدل بنك الأسئلة للدرس/الدروس المستهدفة قبل الإضافة؛ وإلا يضيف الأسئلة إلى الموجود. بعد الاستيراد يحفظ البنك المحلي ويحدّث صفحة الاختبار.
- توجد نقطة تحقق مهمة للهيكلة الجديدة: بعض أشكال JSON تحدد معرف الدرس داخل الملف بدل القائمة، أو توزع على عدة مفاتيح. عند الانتقال إلى ملفات مستقلة يجب التحقق من كل ID مقابل الفهرس المركزي، ورفض/إظهار خطأ واضح لأي ID غير معروف، ثم كتابة ملفات الأسئلة لكل درس والفهرس لا يتغير إلا إذا أُنشئ درس جديد من مسار الدروس. لا يجوز إسقاط دعم الاستيراد متعدد الدروس.

### خريطة مسارات الأسئلة المؤكدة
| العملية | المصدر الحالي | السلوك المطلوب بعد الترحيل |
|---|---|---|
| سؤال مفرد | `addSingleQuestionFromModal` | حفظ في ملف أسئلة الدرس المختار فقط |
| JSON: `questions` مع id/code | `parseAndImportBulkQuestions` | حلّ ID عبر الفهرس ثم حفظ ملف ذلك الدرس |
| JSON: array | `parseAndImportBulkQuestions` | حفظ في ملف أسئلة الدرس المختار |
| JSON: object of arrays | `parseAndImportBulkQuestions` | تحقق لكل درس وحفظ كل ملف على حدة ضمن دفعة واحدة |
| نص + answer key | Smart Text Parser | الحفاظ على parser وصيغة السؤال والتفسير والإجابة الصحيحة |
| حذف سؤال مفرد/متعدد | `deleteQuizQuestion`, `deleteSingleQuestionNow`, `confirmDeleteSelectedQuestions` | تحديث ملف الأسئلة المعني دون التأثير على بقية الدروس |

لا تزال الحاجة قائمة لاختبار runtime لجميع الصيغ، خصوصًا replace-existing والاستيراد متعدد الدروس، بعد تنفيذ التخزين الجديد.

## 12. تتبّع روابط الاختصارات والقاموس والتعديل والترتيب

تم فحص ملفات visit-counter.js وapp-core.js وdictionary-manager.js على الفروع الثلاثة. السلوك متطابق في النقاط الجوهرية التالية:

### الاختصارات (Shortcuts)
- الاختصار يمكن أن يكون عامًا أو مرتبطًا بدرس/أكثر عبر chapterIds، كما يمكن أن يحمل مواضع عرض خاصة عبر chapterPlacements، بما فيها مواضع قواعد Grammar.
- حذف الاختصار ذي _linkId يحذف كل النسخ/العلاقات التي تحمل نفس المعرف؛ أما الاختصار المحلي القديم فيُحذف من bucket واحد. هذا يثبت أن التخزين الجديد يجب أن يفصل كيان الاختصار عن روابطه، أو على الأقل يحافظ على معرف ثابت يمنع حذف نسخة مرتبطة بأكثر من درس.
- إعادة ترتيب الاختصارات الحالية تعمل داخل bucket واحد فقط عبر moveShortcutItem()، ثم تحفظ shortcutsBank كاملًا في LocalStorage. لا توجد في المسار الذي تم فحصه عملية لإعادة ترتيب الدروس نفسها.
- اختصارات قواعد Grammar تُعرض من rule.shortcut داخل بيانات الدرس، بينما الاختصارات الإضافية تُدار في بنك منفصل. يجب عدم دمج النوعين بطريقة تفقد موضع العرض أو الارتباط بالقاعدة.

### القاموس (Dictionary)
- dictionary-manager.js يحتفظ بمخزن LocalStorage مجمّع حسب bucket: درس بعينه أو general.
- كل كلمة يمكن أن تحمل chapterIds متعددة، وruleLinks متعددة، وisGeneral، إضافة إلى المعاني والأمثلة والمرادفات والخصائص اللغوية والملاحظات.
- importText() وimportLesson() يدمجان البيانات في المخزن، مع مزامنة روابط الكلمة عبر الـ buckets حتى تظل metadata موحدة للكلمة نفسها.
- removeChapter() لا يحذف الكلمة لمجرد حذف درس واحد إذا كانت مرتبطة بدروس أخرى أو بالقسم العام؛ بل يزيل رابط الدرس ورابط القاعدة فقط، وينقل الكلمات العامة اليتيمة إلى bucket العام عند الحاجة.
- insertRules() وremoveRule() يعيدان ضبط أرقام ارتباطات القواعد عند إدراج/حذف قاعدة، لذلك أي تخزين مستقل للقواعد يجب أن يحافظ على تحديث روابط القاموس والاختصارات في نفس العملية.
- مدير القاموس الحالي يحفظ محليًا فقط؛ لم يثبت بعد مسار GitHub دائم مستقل لمخزن القاموس. لا يجوز اعتبار استيراد القاموس ناجحًا على GitHub بمجرد نجاح LocalStorage.

### تعديل المحتوى
- openEditContentModal() يفتح نموذج التعديل للقواعد وRedemittel والحوار والاختصار، ويحمل JSON الأصلي والحقول المرئية.
- submitAddContent() يعالج وضع التعديل والإضافة داخل نفس مسار Admin. عند الترحيل يجب تحديد الملف/الملفات المتأثرة حسب نوع العنصر، لا إعادة كتابة كل بيانات الدروس.
- تعديل قاعدة قد يؤثر على ruleLinks وchapterPlacements التابعة لها؛ تعديل/حذف عنصر مشترك يجب أن يحافظ على الروابط الأخرى.
- لم يظهر مسار Admin مستقل لإعادة ترتيب الدروس نفسها؛ الموجود المؤكد هو إعادة ترتيب الاختصارات داخل bucket. ترتيب الدروس الحالي يُشتق من ترتيب bookData/الفرز حسب رقم ID في التحميل، وهذا لا يحقق شرط ترتيب مركزي قابل للتحكم. يجب أن يكون ترتيب manifest صريحًا، وألا يُعاد فرزه رقميًا بعد تحميله.

### خريطة المحتوى والعلاقات الناتجة
| نوع المحتوى | مكانه الحالي | العلاقة التي يجب الحفاظ عليها |
|---|---|---|
| بيانات الدرس وقواعده وحواراته وRedemittel | bookData داخل ملف Kapitel aggregate | ملكية الدرس؛ التفاصيل في ملف الدرس المستقل |
| أسئلة الدرس | quizBank[chapterId] | ملف أسئلة مستقل لكل درس |
| Shortcut إضافي | shortcutsBank buckets | معرف ثابت + روابط متعددة/عام + placements |
| Shortcut داخل قاعدة | rule.shortcut | يتبع القاعدة داخل ملف الدرس |
| مفردات القاموس | مخزن Dictionary حسب bucket | كلمة واحدة قد ترتبط بأكثر من درس وقاعدة وبالقسم العام |
| HTML مخصص للدرس | customChapterHTML في LocalStorage | مفتاحه lesson ID؛ يلزم قرار صريح حول نقله إلى ملف الدرس أو إبقائه draft محليًا |
| ترتيب الدروس | فرز bookData الحالي | يجب أن يصبح ترتيب manifest هو المرجع دون فرز رقمي لاحق |

### بوابة ما قبل التنفيذ
- [x] تأكيد نموذج روابط الاختصارات متعددة الدروس والقواعد.
- [x] تأكيد أن القاموس يدعم روابط متعددة وعامة وأن حذف الدرس يزيل العلاقة لا الكلمة المشتركة.
- [x] تأكيد أن إعادة ترتيب الدروس غير متاحة حاليًا كعملية Admin مستقلة.
- [ ] اعتماد شكل تخزين الاختصارات والقاموس النهائي وملكية كل ملف.
- [ ] تحديد مصير customChapterHTML في البنية الجديدة.
- [ ] تتبّع كامل لكل فروع تعديل الاختصار والقاموس، واختبارها runtime.
- [ ] بدء التنفيذ بعد اكتمال الخريطة ومراجعتها، وليس ضمن هذا التدقيق.

لم يتم تعديل كود التشغيل أو ملفات البيانات أو بيانات B1 التجريبية في هذه المرحلة.

## 13. تتبّع الحفظ الدائم ونتائج التعديل والحذف

تم استكمال تتبّع مسار submitAddContent وconfirmDeleteContent وconfirmDeleteFullChapter وGH_SYNC.pushChanges وsaveInlineEdits.

### نتائج مؤكدة
- الإضافة/التعديل العاديين للقواعد وRedemittel والحوار تُعدّل bookData في الذاكرة ثم تعتمد على حفظ الكتاب؛ أما الأسئلة فتُعدّل quizBank وتُحفظ منفصلة. عند الانتقال إلى ملفات الدروس يجب أن تُوجّه كل عملية إلى ملف الدرس المعني فقط، مع تحديث manifest عند الحاجة.
- تعديل Shortcut مشترك يعيد إنشاء النسخ المرتبطة اعتمادًا على _linkId وchapterIds وchapterPlacements. الحذف من Admin يحذف كل النسخ ذات _linkId؛ لذلك أي تصميم جديد يجب أن يحافظ على معنى حذف الكيان المشترك مقابل فك ارتباط درس واحد، وألا يفقد placements.
- حذف درس كامل يستدعي Dictionary Manager لإزالة روابط الدرس والقواعد، ويحذف HTML المحلي لذلك الدرس، ويحذف بنك أسئلته، ويزيل روابطه وplacements من الاختصارات، ثم يحذف سجل الدرس من bookData. هذه العملية متعددة الملفات/المخازن ويجب أن تصبح معاملة منطقية واحدة تشمل manifest والدرس والأسئلة والاختصارات والقاموس.
- حذف قاعدة يعيد ترقيم ruleLinks في القاموس وrule placements في الاختصارات، ثم يحذف القاعدة ويعيد ترقيم قواعد الدرس. يجب تنفيذ كل تحديثات العلاقات مع ملف الدرس وملفات الروابط ذات الصلة قبل اعتماد الحفظ.
- GH_SYNC.pushChanges يرفع الكتاب والأسئلة والقاموس والاختصارات ضمن commit batch واحد، لكنه يكتب حاليًا إلى صيغ aggregate أو المسارات القديمة حسب GH_META. هذه نقطة جيدة لإعادة الاستخدام: commitBatch يدعم عدة ملفات وعمليات حذف في commit واحد؛ المطلوب إعادة بناء طبقة التخطيط للملفات (manifest + lesson + quiz + روابط) بدل تغيير آلية GitHub نفسها دون داعٍ.
- قاموس الكلمات ليس LocalStorage فقط كما ظهر في تتبع مدير القاموس وحده: pushChanges يستدعي getExportData() ويقارن الناتج مع GH_META.dictionaryPath (افتراضيًا data/dictionary/additions.json) ثم يرفعه في نفس الدفعة. لكن الإضافة تُحفظ أولًا محليًا، ولا تصبح دائمة على GitHub إلا بعد الضغط على حفظ GitHub. يجب الحفاظ على هذا الفصل الواضح بين draft المحلي والنشر الدائم.
- saveInlineEdits يحفظ HTML المعدل في LocalStorage فقط تحت EDITED_HTML_CHAPS_KEY؛ لم يظهر له مسار رفع دائم في pushChanges. بالتالي HTML المخصص لا يدخل حاليًا في ملفات GitHub عبر مسار الحفظ العادي. يلزم قرار معماري: إما نقله إلى ملف مستقل لكل درس وربطه بالدرس، أو توثيقه كمسودة محلية فقط. لا يجوز افتراض أنه محفوظ دائمًا.
- لا توجد عملية مستقلة لترتيب الدروس في Admin الحالي؛ manifest القادم يجب أن يكون المصدر الصريح للترتيب، وتحديث الترتيب يجب أن ينعكس في index دون إعادة كتابة كل ملفات الدروس.

### متطلبات تنفيذ مشتقة
1. إنشاء/تعديل الدرس: commit batch يشمل ملف الدرس وملف أسئلته عند الحاجة وسجل الفهرس المركزي بالحقول المتفق عليها.
2. حذف الدرس: commit batch يحذف ملف الدرس والأسئلة، ويحدّث manifest وملفات/مخازن العلاقات المتأثرة دون حذف العناصر المشتركة التي ما زالت مستخدمة.
3. تعديل/حذف قاعدة: تحديث روابط القاموس والاختصارات المرتبطة بالقواعد مع إعادة ترقيم ruleIndex وplacements بصورة متسقة.
4. القاموس: الاحتفاظ بملف durable واضح، مع إبقاء draft المحلي منفصلًا عن حالة GitHub حتى تأكيد نجاح commit.
5. HTML المخصص: لا يُنقل تلقائيًا ولا يُفقد؛ يجب حسم هل هو محتوى دائم في ملف lesson HTML منفصل أم draft محلي.
6. الترتيب: manifest صريح يحفظ ترتيب العرض، دون الاعتماد على ترقيم IDs.

### حالة التدقيق
- [x] تتبّع الإضافة والتعديل والحذف وعلاقات الدرس/القاعدة/الاختصار/القاموس.
- [x] تتبّع نقطة الحفظ الدائم على GitHub وتأكيد أن commitBatch يمكنه تجميع عدة ملفات وحذفها.
- [x] اكتشاف أن customChapterHTML محلي فقط في المسار الحالي.
- [ ] اعتماد شكل الملفات النهائي للقاموس والاختصارات وHTML المخصص.
- [ ] اختبار runtime لمسارات Admin والحفظ والفشل/إعادة المحاولة.
- [ ] لا يبدأ ترحيل البيانات أو تعديل كود التشغيل قبل إكمال التصميم والتحقق من توافق الملفات الفعلية.

لم يتم تعديل كود التشغيل أو ملفات البيانات أو بيانات B1 التجريبية في هذه المرحلة.

## 14. التحقق من حقول بطاقة الفهرس الحالية

تمت مراجعة data/book/Kapitel.json وrenderChapterIndexPage() على المواقع الثلاثة.

- سجل الدرس الحالي يحتوي: id وcode وtitleDe وtitleAr وcurriculumTopics وintroAr، بالإضافة إلى محتوى الدرس التفصيلي rules وdialogues وstructures.
- بطاقة الفهرس الحالية تعرض فعليًا: code وtitleDe وtitleAr وcurriculumTopics، كما تحسب عدد القواعد من rules وعدد Redemittel من structures وعدد الحوارات من dialogues، وتستخدم id للتنقل إلى الدرس.
- introAr موجود في سجل الدرس لكنه لا يظهر في بطاقة الفهرس الحالية؛ لذلك لا يُدرج تلقائيًا في projection الخاص بالفهرس إلا إذا تقرر لاحقًا أنه حقل عرض معتمد.
- بناءً على التنفيذ الحالي، الحد الأدنى المؤكد لسجل الفهرس هو id وcode وtitleDe وtitleAr وcurriculumTopics، مع حقل ترتيب صريح يضاف إلى تصميم manifest بوصفه متطلبًا معماريًا متفقًا عليه. ويمكن إما تخزين العدادات المشتقة أو حسابها من ملف الدرس؛ لا ينبغي تكرارها في manifest دون حاجة. يجب أن يتضمن manifest كذلك مراجع مسارات ملف الدرس وملف الأسئلة وفق التصميم الجديد.
- هذا التحقق لا يغيّر محتوى B1 الاختباري؛ القيم الحالية في B1 تظل كما هي.

هذا التوثيق يحدد الحقول الموجودة فعلًا في واجهة الفهرس ولا يخترع حقول عرض جديدة. عند كتابة schema النهائي يجب مراجعة بطاقة الفهرس في كل مستوى للتأكد من أي اختلافات خاصة بالمستوى.

## 15. تدقيق تحميل البيانات وPWA/Offline Cache

تم فحص `loadBookData()` و`hydrateFromCache()` و`sw.js` وملفات `index.html` على المواقع الثلاثة. البنية الحالية متطابقة في طريقة التحميل الأساسية.

### التحميل الحالي
- `loadBookData()` يطلب بالتوازي أربعة ملفات ثابتة: `data/book/Kapitel.json` و`data/quiz/Fragen.json` و`data/shortcuts/shortcuts.json` و`data/dictionary/additions.json`.
- يحافظ على snapshot المعروض أثناء انتظار الشبكة، ولا يستبدله إذا فشل ملف الكتاب أو رجع فارغًا. بعد نجاح الكتاب يعيد بناء `bookData` و`quizBank` و`shortcutsBank` وبيانات GH_META، ثم يحفظ snapshot مجمعًا في LocalStorage تحت مفتاح `SITE_CONFIG.ID + _GH_FAST_CACHE`.
- `hydrateFromCache()` يستعيد الكتاب والأسئلة والاختصارات وcustomChapterHTML وmetadata من هذا الـ snapshot قبل/عند فشل التحميل الشبكي. يجب الحفاظ على التوافق أو توفير versioned migration لهذا الكاش عند الانتقال إلى manifest.
- يوجد `sortChapters()` يفرز الدروس رقميًا حسب أرقام IDs بعد التحميل؛ هذا سيتعارض مع ترتيب manifest الصريح ويجب إزالته/استبداله بالحفاظ على ترتيب manifest كما هو.
- `fetchDirectJson()` يجرب المسار المحلي أولًا ثم raw GitHub branch، مع `cache: no-cache`. إذا فشل طلب ملف مستقل، يرجع null؛ لذلك loader الجديد يجب أن يميز بين ملف اختياري وملف أساسي مطلوب، وألا يقبل manifest ناقص الملفات أو يبني snapshot جزئيًا.

### Service Worker
- `APP_SHELL` يحتوي ملفات الواجهة و`data/lesetexte/index.json`، لكنه لا يحتوي ملفات الكتاب والأسئلة المجمعة صراحةً؛ تُخزّن حاليًا عند طلبها من خلال fetch handler.
- `sw.js` يعالج كل JSON تحت `/data/` باستخدام `networkFirst`: يجرب الشبكة، ويكتب الرد الناجح في cache، وعند فشل الشبكة يعيد النسخة المخزنة إن وجدت.
- هذا النمط يدعم ملفات الدروس والأسئلة الجديدة تلقائيًا من حيث المسارات دون تعديل قائمة APP_SHELL، بشرط أن يطلبها التطبيق مرة واحدة على الأقل قبل العمل Offline. لكنه لا يضمن وجود كل ملفات الدروس في أول استخدام Offline ما لم تُحمّل مسبقًا.
- تثبيت Service Worker يستخدم `cache.addAll(APP_SHELL)`؛ فشل أحد ملفات shell قد يفشل install بالكامل. لا ينبغي وضع كل ملفات الدروس المتغيرة داخل APP_SHELL لأن ذلك يضاعف قائمة precache ويجعل التثبيت حساسًا لأي ملف مفقود؛ الأفضل أن يحمل loader manifest ثم الملفات ويترك SW يخزنها ديناميكيًا.
- عند تحديث إصدار SW، يتم حذف كل cache قديم يبدأ بـ `spektrum-pwa-shell-` ثم `clients.claim()`. يجب التأكد من أن loader الجديد اكتمل وحفظ بياناته المحلية قبل أن يفرض تحديث الصفحة، مع استمرار آلية التحديث الآمن الحالية.

### متطلبات loader الجديد
1. جلب manifest أولًا والتحقق من schema والإصدار وترتيب الدروس الفريد ومراجع الملفات.
2. جلب ملفات الدروس والأسئلة المطلوبة وفق manifest، مع concurrency محدود لتجنب burst طلبات غير ضروري.
3. اعتبار ملفات الدروس الأساسية إلزامية؛ لا تبديل للـ snapshot الحالي إلا بعد نجاح التحقق من كل الملفات المطلوبة ومطابقة IDs. يمكن السماح بملف أسئلة فارغ إذا كان ذلك معرفًا صراحةً في manifest.
4. إعادة بناء `bookData` و`quizBank` بالترتيب الموجود في manifest دون فرز رقمي، مع الإبقاء على واجهات المستهلك الحالية مؤقتًا لتجنب كسر الشاشات والامتحانات.
5. حفظ snapshot محلي versioned يتضمن manifest وبيانات الملفات وGH_META، مع fallback آمن إلى الكاش القديم عند الترقية الأولى ثم ترحيله بعد نجاح القراءة.
6. الحفاظ على fetch handler الحالي الذي يخزن JSON ديناميكيًا، مع اختبار offline cold/warm: أول زيارة Online، ثم Offline بعد اكتمال التحميل، ثم تحديث Online والتحقق من عدم اختلاط manifest قديم بملفات جديدة.
7. لا تعتمد على أن وجود الملف في GitHub يعني أنه متاح Offline؛ يجب إثبات أن طلبه اكتمل وتخزينه في Cache Storage أو snapshot المحلي.

### حالة التدقيق
- [x] تتبّع مصادر التحميل الأساسية وLocalStorage fast cache.
- [x] تتبّع قواعد تخزين JSON في Service Worker وسلوك Offline fallback.
- [x] اكتشاف تعارض الفرز الرقمي مع ترتيب manifest.
- [ ] تصميم manifest schema النهائي وآلية versioning/atomic snapshot.
- [ ] اختبار runtime للشبكة البطيئة، فشل ملف واحد، offline بعد زيارة سابقة، وcold offline.
- [ ] لا تغيير في كود التشغيل أو Service Worker أو البيانات خلال هذا التدقيق.

لم يتم تعديل كود التشغيل أو ملفات البيانات أو بيانات B1 التجريبية في هذه المرحلة.

## 16. تدقيق محرك الامتحانات والنماذج الستة

تمت مراجعة getAllOrderedQuestions() وinitQuizSession() وopenModel6ChapterPicker() وrenderQuizView() وطبقة حفظ/استعادة المحاولات في app-core.js على المواقع الثلاثة. المنطق الأساسي متطابق.

### النماذج 1–5 حاليًا
- يجمع getAllOrderedQuestions() الأسئلة بترتيب bookData، ويضيف metadata داخلية: origChapterId وorigIdx وchapterCode وchapterTitle.
- يوزع كل الأسئلة على النماذج باستخدام رقم الفهرس العام modulo 5، ثم يعمل shuffle لقائمة كل نموذج. لذلك أحجام النماذج متقاربة إجمالًا، لكن لا توجد حصة صريحة من كل درس؛ وقد يحصل نموذج على عدد أكبر من درس وأقل من درس آخر.
- شارات أعداد الأسئلة المعروضة للنماذج تستخدم نفس modulo، أي أنها تعرض التوزيع الحالي ولا تثبت التوزيع المطلوب لكل درس.
- المطلوب في التصميم الجديد: حساب حصة مستقلة لكل درس ولكل نموذج، وتوزيع أسئلة الدرس على النماذج الخمسة بأكبر قدر ممكن من التساوي. لا يتم تعويض نقص درس من أسئلة درس آخر بصمت؛ يجب تسجيل/إظهار النقص وفق سياسة واضحة. بعد تجميع الحصص، نستخدم ترتيبًا متداخلًا/متوازنًا ثم shuffle مضبوطًا لتقليل ظهور أسئلة الدرس أو القاعدة نفسها متتالية، بدل الاعتماد على shuffle عشوائي وحده.

### النموذج 6 حاليًا — تعارض يحتاج حسمًا قبل التنفيذ
- واجهة الاختيار تشترط درسين على الأقل، وكذلك استعادة الرابط المحفوظ تقبل MODEL_6:<ids> فقط إذا احتوى على درسين أو أكثر.
- عند اختيار درسين يكون الهدف 40 سؤالًا؛ وعند اختيار أكثر من درسين يكون الهدف 60 سؤالًا، مع سقف المتاح.
- طلب التصميم المعتمد سابقًا يذكر اختيار 1 أو 2 أو 3 أو 4 دروس. إذن اختيار درس واحد غير مدعوم حاليًا، ولا يوجد في الكود هدف محدد له. يجب حسم عدد أسئلة حالة الدرس الواحد قبل تعديل المحرك؛ لا نخترع رقمًا ولا نغيّر قواعد 40/60 الحالية من تلقاء أنفسنا.
- التصفية نفسها تعتمد على origChapterId، وهو مناسب للاستمرار مع manifest ما دام ID ثابتًا.

### العرض، الإجابات، والمحاولات
- في نماذج MODEL_* يخفي العرض الحالي chapterCode من بطاقة السؤال؛ ولا يعرض chapterTitle داخل البطاقة أصلًا. يظل الاثنان ضمن snapshot المحاولة، مع origChapterId وorigIdx.
- shuffleExamOptions() يربط كل اختيار بعلامة هل هو الصحيح ثم يعيد حساب correct بعد الخلط؛ يجب الحفاظ على هذا السلوك واختباره.
- حفظ المحاولة النشطة والأرشيف والنتيجة والتقدم والتحليلات يعتمد على selectedQuizChapter وترتيب الأسئلة داخل المحاولة. examRestore() يقارن طول الأسئلة المحفوظة بالطول الحالي فقط؛ إذا تغيّر محتوى الأسئلة أو توزيعها مع بقاء العدد نفسه فقد يستعيد محاولة قديمة على مجموعة مختلفة. نحتاج examAlgorithmVersion أو بصمة لمجموعة الأسئلة/الـ manifest، مع إبقاء snapshots القديمة قابلة للعرض وعدم ربط إجاباتها بأسئلة جديدة.
- الأسئلة الحالية لا تحمل معرّفًا ثابتًا موحدًا في كل السجلات؛ origIdx يتغير عند الحذف أو إعادة الترتيب. يوصى بإضافة questionId ثابت لكل سؤال عند الترحيل، واستخدامه داخليًا للتحليلات والتحرير، مع إبقاء origIdx للتوافق فقط.
- يجب أن تظل اختبارات الدرس الفردية وكل خصائص الإجابة والتفسير والتقدم والنتائج والمحاولات والتحليلات متاحة بعد إعادة البناء.

## 17. تدقيق Admin والحفظ إلى GitHub

- saveBookData() وsaveQuizBank() وsaveShortcutsBank() تحفظ النسخ المجمعة محليًا في LocalStorage؛ النشر الدائم يتم عند الحفظ الصريح عبر GH_SYNC.pushChanges().
- GH_SYNC.commitBatch() ينشئ Git tree وcommit واحدًا لدفعة الرفع والحذف، ثم يحدّث مرجع الفرع. هذه الآلية مناسبة لحفظ ملفات الدرس والأسئلة والفهرس في commit واحد، ويجب إعادة استخدام batch mechanism بدل عمليات حفظ منفصلة.
- حماية الفرع تمنع الكتابة إذا لم يتم تأكيد branch صريح أو إذا كان main؛ وGitHub token يبقى في جلسة الصفحة ولا يُحفظ في LocalStorage. يجب الحفاظ على ذلك.
- qModalChapterSelect يُملأ ديناميكيًا من الدروس، لكن addTargetChapterSelect ثابت في HTML من k1 إلى k11، بينما اختيار موضع استيراد الفصل الكامل يحتوي نطاقًا ثابتًا حتى k12. هذا لا يحقق شرط عدد الدروس الديناميكي، كما أن مسار إضافة المحتوى العادي لا يعرض كل الدروس بصورة متسقة.
- لم يظهر مسار مستقل واضح لإنشاء Lesson ID جديد مع إنشاء ملفي المحتوى والأسئلة وتحديث manifest؛ الموجود يتضمن استيراد/تعديل محتوى فصل واختيار هدف من قائمة ثابتة. يجب بناء إضافة الدرس كعملية CRUD حقيقية داخل Admin الحالي، لا إنشاء محرر ثانٍ.
- كل أنواع المحتوى الموجودة يجب أن تبقى متاحة: قواعد، Redemittel/structures، Dialoge، shortcuts، dictionary additions، Lesetexte، الأسئلة المفردة والمجمعة، حذف سؤال واحد أو عدة أسئلة، حذف محتوى حسب النوع والدرس، وتحرير HTML الداخلي.
- عند الترحيل، اختيار الدرس في Admin يحدد ملف الحفظ الوحيد الخاص به؛ لا يُعاد كتابة ملفات كل الدروس عند تعديل درس واحد. إنشاء/تعديل/ترتيب/حذف الدرس يحدّث manifest وملفاته في batch واحدة، مع حذف الملفات التابعة عند حذف الدرس.
- ملاحظة تصحيحية للتقرير السابق: saveInlineEdits() يخزن HTML محليًا أولًا، لكن pushChanges() يستدعيه قبل تجهيز الرفع، وghFormatChapterPayload() يضمّن customHtml في payload الفصل؛ لذلك يمكن أن يُرفع HTML المخصص مع حفظ بيانات الفصل على GitHub. يجب الحفاظ على هذا السلوك في الملف المستقل الجديد وعدم اعتباره LocalStorage-only.
- تكامل Lesetexte يستخدم window.SPEKTRUM_GH_SYNC.saveFiles/saveChanges، وهي تمر عبر GH_SYNC.pushChanges() نفسه. لذلك حفظ Lesetexte قد يضمّن أيضًا تغييرات أخرى معلقة في book/quiz/shortcuts إذا كانت مختلفة عن originals. يجب عزل عمليات الحفظ أو إظهار ذلك بوضوح حتى لا يؤدي حفظ نص إلى نشر تعديلات Admin أخرى غير مقصودة.

## 18. تدقيق القاموس والاختصارات والعلاقات

### القاموس
- بيانات القاموس الأساسية محملة من assets/dictionary-data.js (وملف minified المستخدم في الصفحة)، بينما إضافات Admin تحفظ محليًا في DICTIONARY_ADDITIONS_V1 وتُرفع إلى data/dictionary/additions.json.
- dictionary-manager.js يدمج الكلمات والمعاني والأمثلة ومجموعات المرادفات، ويحتفظ بروابط chapterIds المتعددة وruleLinks، ويدعم الكلمات العامة. حذف درس يزيل ارتباط هذا الدرس/قواعده دون حذف كلمة ما زالت مرتبطة بدروس أخرى أو عامة.
- insertRules() وremoveRule() يعيدان ترقيم روابط القواعد؛ يجب الحفاظ على تحديث ruleLinks وshortcut placements عند إعادة ترتيب/حذف قاعدة.
- عند إضافة vocabulary داخل ملف الدرس مستقبلًا، يجب أن يدمجها مجمّع Vokabular مع القاموس الحالي دون نسخ مكرر، مع الاحتفاظ بمصدر الكلمة وروابط الدرس والقواعد، وعدم إفساد الإضافات العامة أو تعدد الروابط.

### الاختصارات
- الاختصارات العامة والموزعة على الدروس حاليًا في bank مجمع، وقد توجد shortcut داخل القاعدة نفسها (rule.shortcut) أو في bank منفصل.
- الاختصار المشترك قد يحمل _linkId وchapterIds وchapterPlacements، وقد يكون له أكثر من ظهور أو ربط بقاعدة. حذف ارتباط درس واحد يجب ألا يحذف النسخ المرتبطة بدروس أخرى؛ الحذف النهائي للاختصار المشترك يجب أن يحترم هوية الرابط المشتركة.
- moveShortcutItem() يحرك العنصر داخل bucket واحد فقط؛ لا يعني ذلك إعادة ترتيب كل النسخ المرتبطة. يجب الحفاظ على هذا السلوك أو توثيق ترتيب placement لكل درس/قاعدة في schema الجديد.
- المطلوب ليس نقل القاموس أو الاختصارات إلى ملفات الدروس بلا تمييز؛ يلزم تحديد مصدر الحقيقة لكل نوع، مع الإبقاء على التجميع الحالي كواجهة قراءة مؤقتة إلى أن تنتهي كل المستهلكات.

## 19. تدقيق Lesetexte وربطه بالمعمارية

- assets/lesetexte.js يحمل data/lesetexte/index.json أولًا ثم ملف topic عند فتحه؛ يحتفظ بموضوع واحد فقط في topicData في الذاكرة، ويعتمد على Service Worker لتخزين ملفات JSON عند الطلب. لا يوجد تحميل مسبق لكل الموضوعات.
- Admin الخاص بـ Lesetexte يدعم إنشاء/تعديل/حذف النصوص والموضوعات واستيراد JSON، ويحدّث index وملف topic باستخدام batch save. يجب إبقاؤه جزءًا من Admin الحالي/التدفق القائم وعدم تكرار محرر.
- في A1 يوجد حاليًا خمسة ملفات topic JSON في الشجرة، لكن data/lesetexte/index.json يحتوي topics: []؛ هذه الملفات غير قابلة للوصول عبر الفهرس الحالي وتحتاج قرارًا صريحًا: استعادة ربطها أم اعتبارها ملفات اختبار/قديمة. لا تُحذف تلقائيًا.
- فهرس A2 وB1 الحاليان فارغان أيضًا. يظل B1 test dataset ولا يتم تعديل بياناته التجريبية ضمن الترحيل.
- يجب إبقاء Lesetexte كقسم مستقل ببياناته وعلاقاته الحالية؛ لا ندمج ملفات النصوص مع ملف درس القواعد إلا إذا أُضيف ربط معتمد وصريح في schema. وأي ربط مستقبلي بالدرس لا ينبغي أن يجعل حذف الدرس يحذف نصًا مستقلًا دون قاعدة حذف معتمدة.

## 20. خلاصة المعمارية ومتطلبات القبول قبل بدء التنفيذ

1. manifest مركزي هو مصدر الحقيقة لمعرفات الدروس وترتيبها وبيانات بطاقة الفهرس ومرجع ملف المحتوى ومرجع ملف الأسئلة.
2. ملف محتوى مستقل لكل درس، وملف أسئلة مستقل لكل درس؛ يحتفظ ملف المحتوى بحقول الدرس الحالية بما فيها introAr وrules وdialogues وstructures وcustomHtml، بينما يظل إسقاط الفهرس بالحقول المتفق عليها: id وcode وtitleDe وtitleAr وcurriculumTopics، مع order ومراجع الملفات.
3. واجهات القراءة الحالية (bookData وquizBank وshortcutsBank) يعاد بناؤها من الملفات الجديدة مؤقتًا لتقليل مخاطر كسر الصفحات، ثم تُزال فقط بعد تدقيق كل المستهلكات.
4. كل CRUD يكتب الملفات المتأثرة فقط مع manifest في Git commit واحد؛ لا كتابة إلى aggregate legacy بعد اكتمال الترحيل، مع migration موثقة ونسخة رجوع.
5. توزيع النماذج 1–5 يكون بحصص لكل درس ولكل نموذج، مع معالجة نقص الأسئلة دون تعويض صامت، وتداخل الأسئلة قبل الخلط لتقليل التتابع من نفس المصدر.
6. نموذج 6 يحتاج حسم هدف اختيار درس واحد؛ الوضع الحالي يدعم 2–4 فقط.
7. كل اختبار يحتفظ بمعرّفات الدروس والأسئلة داخليًا، ولا يعرض اسم Kapitel للطالب في النماذج الستة.
8. اختبار قبول شامل: إضافة درس جديد بمعرّف غير متوقع، تعديل عنوانه وملخصه، تغيير ترتيبه، إضافة/تعديل/حذف سؤال، استيراد دفعة أسئلة، حذف درس مع اختبار الروابط المشتركة، حفظ HTML، dictionary وshortcuts متعددة الروابط، ستة نماذج، استعادة محاولة قديمة، تحديث Online ثم Offline، وقياس عدم تحميل الملفات المجمعة القديمة بعد الترحيل.
9. اختبار على A1 وA2 وB1، مع اعتبار بيانات B1 التجريبية read-only وعدم تعديلها.
10. لا يبدأ تعديل كود التشغيل قبل حسم نقاط التعارض، إنهاء schema النهائي، ووضع خطة migration/rollback؛ لا merge ولا deploy ضمن هذه المرحلة.

### حالة المراجعة
- [x] تدقيق loader وService Worker وOffline cache.
- [x] تدقيق توزيع الامتحانات ومحاولات الحفظ والاستعادة.
- [x] تدقيق Admin وGitHub batch writes ومحددات الدروس الثابتة.
- [x] تدقيق القاموس والاختصارات وروابط الدروس والقواعد.
- [x] تدقيق Lesetexte وعلاقته بالفهرس والـ Admin.
- [ ] حسم اختيار درس واحد في Model 6.
- [ ] حسم مصير ملفات Lesetexte الخمسة غير المرتبطة بفهرس A1.
- [ ] اعتماد schema النهائي وخطة migration/rollback واختبارات runtime قبل التنفيذ.

لم يتم تعديل أي كود تشغيل أو بيانات دروس/أسئلة في هذه المراجعة. بيانات B1 التجريبية بقيت كما هي.

## 21. تدقيق مسار البناء والملفات الفعلية التي يشغلها الموقع

- index.html يحمل ملفات JavaScript المصغرة (.min.js)، ومنها app-core.min.js وdictionary-manager.min.js وlesetexte.min.js؛ لذلك تعديل ملفات المصدر وحدها لا يغيّر النسخة التي ينفذها الطالب قبل توليد النسخ المصغرة.
- workflow tailwind-build.yml يعمل على V8-audit، ويتحقق من syntax لملفات المصدر، ثم يولّد نسخ Terser المصغرة، ويتحقق من syntax للنسخ الناتجة، ويولّد CSS ثم يرفع commit تلقائيًا للملفات الناتجة. المصدر غير المصغر هو مكان التعديل، والنسخ المصغرة artifacts مولدة لا تُعدّل يدويًا.
- workflow pagespeed-audit.yml يقيس نسخة main وV8-audit محليًا في CI، ويحتفظ بالتقارير 14 يومًا. هذه المقارنة مفيدة للاتجاهات وليست بديلًا عن PSI للإنتاج أو اختبارًا يدويًا على متصفح حقيقي.
- أي ترحيل للبيانات يجب أن يختبر النسخة المنشورة فعليًا من الملفات المصغرة بعد نجاح workflow، لا ملفات المصدر فقط.
- لم يتم تشغيل browser/runtime acceptance tests ضمن هذه المراجعة؛ ما تم هو static source audit وقراءة البيانات والـ workflows.

### اكتمال المراجعة
اكتملت المراجعة الساكنة للمكونات المطلوبة على A1/A2/B1. لا يعني ذلك اكتمال اختبارات التشغيل أو اعتماد schema النهائي؛ تظل نقاط الحسم في القسم 20 بوابة إلزامية قبل التنفيذ.
