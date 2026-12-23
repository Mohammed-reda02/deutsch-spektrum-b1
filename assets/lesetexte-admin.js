(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const INDEX = "data/lesetexte/index.json";
  const CATALOG = "data/lesetexte/themenkatalog.json";
  const B1_INDEX = "data/lesetexte/b1-inhaltsverzeichnis.json";
  let catalogCache = null;
  let b1IndexCache = null;
  let pendingImport = [];

  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[ch]);
  const norm = value => String(value ?? "")
    .trim()
    .replace(/^\d+(?:\.\d+)?[.)]?\s*/, "")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();

  async function loadCatalog(force) {
    if (catalogCache && !force) return catalogCache;
    const response = await fetch(CATALOG + (force ? "?t="+Date.now() : ""), {cache:"no-cache"});
    if (!response.ok) throw new Error("تعذر تحميل الفهرس الموضوعي الأساسي.");
    const data = await response.json();
    if (data.type !== "lesetexte-themenkatalog" || !Array.isArray(data.mainTopics)) {
      throw new Error("ملف الفهرس الموضوعي الأساسي غير صالح.");
    }
    catalogCache = data;
    return data;
  }

  function resolveCategory(category, catalog) {
    if (!category || typeof category !== "object") throw new Error("بيانات category غير موجودة.");
    const mainName = norm(category.main_de);
    const subName = norm(category.sub_de);
    if (!mainName || !subName) throw new Error("category يحتاج main_de وsub_de.");
    const main = catalog.mainTopics.find(item => norm(item.titleDe) === mainName);
    if (!main) throw new Error("الموضوع الرئيسي غير موجود في الفهرس: " + category.main_de);
    const sub = main.subtopics.find(item => norm(item.titleDe) === subName);
    if (!sub) throw new Error("الموضوع الفرعي غير موجود تحت «"+main.titleDe+"»: " + category.sub_de);
    return {
      mainId: main.id,
      mainDe: main.titleDe,
      mainAr: main.titleAr || "",
      subId: sub.id,
      subDe: sub.titleDe,
      subAr: String(category.sub_ar || "").trim()
    };
  }

  function validateLesson(lesson, catalog) {
    if (!lesson || typeof lesson !== "object" || Array.isArray(lesson)) throw new Error("كل عنصر يجب أن يكون كائن JSON مستقلًا.");
    if (lesson.schema_version !== "1.0.0") throw new Error("schema_version يجب أن تكون 1.0.0.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(lesson.id || ""))) throw new Error("معرّف النص غير صالح: "+(lesson.id || "بدون id"));
    if (!lesson.title || !lesson.title.de || !lesson.title.ar) throw new Error("العنوان الألماني والعربي مطلوبان في "+lesson.id+".");
    if (!lesson.level || lesson.level.text !== "B1" || lesson.level.explanation !== "A1") throw new Error("المحتوى المطلوب هنا B1 مع شرح عربي A1: "+lesson.id+".");
    if (!lesson.source || !Array.isArray(lesson.source.source_items)) throw new Error("بيانات المصدر source غير مكتملة في "+lesson.id+".");
    if (!lesson.text || !lesson.text.full_text || !Array.isArray(lesson.text.sentences) || (!lesson.__legacyImport && (lesson.text.sentences.length < 5 || lesson.text.sentences.length > 6)) || (lesson.__legacyImport && lesson.text.sentences.length < 1)) {
      throw new Error("النص يحتاج full_text و5–6 جمل في "+lesson.id+".");
    }
    if (typeof lesson.translation !== "string" || !lesson.translation.trim()) throw new Error("الترجمة الكاملة غير موجودة في "+lesson.id+".");
    if (!Array.isArray(lesson.sentence_analysis) || lesson.sentence_analysis.length !== lesson.text.sentences.length) {
      throw new Error("عدد تحليلات الجمل لا يطابق عدد جمل النص في "+lesson.id+".");
    }
    lesson.sentence_analysis.forEach((item, index) => {
      if (!item || item.original !== lesson.text.sentences[index]) {
        throw new Error("تحليل الجملة رقم "+(index+1)+" لا يطابق النص حرفيًا في "+lesson.id+".");
      }
    });
    if (!Array.isArray(lesson.adjective_analysis) || !Array.isArray(lesson.grammar) || !Array.isArray(lesson.redemittel)) {
      throw new Error("قوائم تحليل الصفات والقواعد وRedemittel يجب أن تكون مصفوفات في "+lesson.id+".");
    }
    if (!lesson.vocabulary || !Array.isArray(lesson.vocabulary.items) || !Array.isArray(lesson.vocabulary.word_relations)) {
      throw new Error("بيانات vocabulary غير مكتملة في "+lesson.id+".");
    }
    if (!Array.isArray(lesson.quiz) || lesson.quiz.length !== 10) throw new Error("كل نص يجب أن يحتوي على 10 أسئلة بالضبط: "+lesson.id+".");
    lesson.quiz.forEach((question, index) => {
      if (!question || !question.question || !Array.isArray(question.options) || !question.correct_answer || !question.explanation_ar) {
        throw new Error("بيانات السؤال رقم "+(index+1)+" غير مكتملة في "+lesson.id+".");
      }
      if (question.options.length) {
        const answer = norm(question.correct_answer);
        const matches = question.options.some(option => norm(option) === answer);
        const letter = String(question.correct_answer).trim().toUpperCase();
        const letterMatch = ["A","B","C","D"].indexOf(letter);
        if (!matches && !(letterMatch >= 0 && letterMatch < question.options.length)) {
          throw new Error("الإجابة الصحيحة للسؤال رقم "+(index+1)+" غير موجودة ضمن الاختيارات في "+lesson.id+".");
        }
      }
    });
    if (!lesson.__legacyImport && (!lesson.reading || !Array.isArray(lesson.reading.detail_questions) || lesson.reading.detail_questions.length < 3 || !Array.isArray(lesson.reading.context_clues))) {
      throw new Error("قسم Lesetraining غير مكتمل في "+lesson.id+".");
    }
    if (!lesson.__legacyImport && (!lesson.speaking || !Array.isArray(lesson.speaking.questions) || lesson.speaking.questions.length < 6 || lesson.speaking.questions.length > 8 ||
        !lesson.speaking.speaking_task || !Array.isArray(lesson.speaking.support_phrases))) {
      throw new Error("قسم Sprechen غير مكتمل في "+lesson.id+".");
    }
    const category = resolveCategory(lesson.category, catalog);
    return {lesson, category};
  }

  function mapLesson(item) {
    const lesson = item.lesson;
    const category = item.category;
    const blocks = [{
      id:"main-text",
      type:"paragraph",
      title:"Lesetext",
      de:lesson.text.full_text,
      ar:lesson.translation,
      comment:""
    }];

    lesson.sentence_analysis.forEach((entry, index) => blocks.push({
      id:"sentence-"+(index+1),
      type:"sentence_analysis",
      title:"Satz für Satz • الجملة "+(index+1),
      sentenceDe:entry.original,
      translationAr:entry.translation_ar || "",
      explanationAr:entry.explanation_ar || "",
      keyItems:entry.key_items || [],
      newExamples:(entry.new_examples || []).map(example => ({
        de:example.de, ar:example.ar, focus:example.focus
      }))
    }));

    if (lesson.adjective_analysis.length) blocks.push({
      id:"adjective-analysis",
      type:"adjective_analysis",
      title:"Adjektivdeklination • تصريف الصفات",
      items:lesson.adjective_analysis.map(item => ({
        surfaceForm:item.surface_form,
        meaningAr:item.meaning_ar,
        baseForm:item.base_form,
        noun:item.noun,
        genus:item.genus,
        case:item.case,
        article:item.article,
        declensionType:item.declension_type,
        ending:item.ending,
        reasonAr:item.reason_ar,
        usage:item.usage
      }))
    });

    lesson.grammar.forEach((item, index) => blocks.push({
      id:"grammar-"+(index+1),
      type:"grammar",
      title:item.name_de,
      nameDe:item.name_de,
      explanationAr:item.explanation_ar,
      structure:item.structure,
      wordOrderAr:item.word_order_ar,
      textExample:item.text_example,
      newExampleDe:item.new_example_de,
      newExampleAr:item.new_example_ar,
      commonMistake:item.common_mistake
    }));

    if (lesson.vocabulary.items.length || lesson.vocabulary.word_relations.length) {
      blocks.push({
        id:"vocabulary",
        type:"vocabulary",
        title:"Wortschatz • المفردات",
        words:lesson.vocabulary.items.map(item => ({
          word:item.word,
          wordType:item.word_type,
          meaningAr:item.meaning_ar,
          genus:item.genus,
          article:item.article,
          plural:item.plural,
          verbForms:item.verb_forms,
          verbProperties:item.verb_properties,
          levelSource:item.level_source,
          usageNote:item.usage_note
        })),
        wordRelations:lesson.vocabulary.word_relations.map(relation => ({
          type:relation.type,
          headword:relation.headword,
          entries:relation.entries.map(entry => ({
            word:entry.word,
            meaningAr:entry.meaning_ar,
            distinctionAr:entry.distinction_ar,
            exampleDe:entry.example_de,
            exampleAr:entry.example_ar
          }))
        }))
      });
    }

    if (lesson.redemittel.length) blocks.push({
      id:"redemittel",
      type:"redemittel",
      title:"Redemittel • التعبيرات",
      items:lesson.redemittel.map(item => ({
        expressionDe:item.expression_de,
        meaningAr:item.meaning_ar,
        whenToUseAr:item.when_to_use_ar,
        exampleDe:item.example_de,
        exampleAr:item.example_ar
      }))
    });

    if (lesson.reading) blocks.push({
      id:"reading",
      type:"reading",
      title:"Lesetraining • فهم القراءة",
      mainIdea:lesson.reading.main_idea,
      detailQuestions:lesson.reading.detail_questions,
      contextClues:lesson.reading.context_clues.map(item => ({
        word:item.word,
        contextMeaningAr:item.context_meaning_ar,
        clue:item.clue
      }))
    });

    if (lesson.speaking) blocks.push({
      id:"speaking",
      type:"speaking",
      title:"Sprechen • المحادثة",
      questions:lesson.speaking.questions,
      instructionDe:lesson.speaking.speaking_task.instruction_de,
      instructionAr:lesson.speaking.speaking_task.instruction_ar,
      targetDuration:lesson.speaking.speaking_task.target_duration,
      requiredPoints:lesson.speaking.speaking_task.required_points,
      supportPhrases:lesson.speaking.support_phrases
    });

    const quiz = lesson.quiz.map(question => {
      const options = question.options.slice();
      let correctIndex = null;
      if (options.length) {
        correctIndex = options.findIndex(option => norm(option) === norm(question.correct_answer));
        if (correctIndex < 0) {
          const letter = ["A","B","C","D"].indexOf(String(question.correct_answer).trim().toUpperCase());
          correctIndex = letter;
        }
      }
      return {
        questionDe:question.question,
        options,
        correctIndex,
        correctAnswer:question.correct_answer,
        explanationAr:question.explanation_ar,
        questionType:question.type
      };
    });

    return {
      id:lesson.id,
      titleDe:lesson.title.de,
      titleAr:lesson.title.ar,
      introAr:lesson.subtitle_ar || "",
      category:{
        mainId:category.mainId,
        mainDe:category.mainDe,
        mainAr:category.mainAr,
        subId:category.subId,
        subDe:category.subDe,
        subAr:category.subAr
      },
      level:lesson.level,
      source:lesson.source,
      blocks,
      quiz
    };
  }

  function normalizeLegacyLesson(text, topic) {
    if (!text || typeof text !== "object" || Array.isArray(text)) {
      throw new Error("كل عنصر داخل topics[].texts[] يجب أن يكون كائنًا مستقلًا.");
    }
    if (text.schema_version !== "1.0.0") {
      throw new Error("النص " + (text.id || "بدون id") + ": schema_version يجب أن تكون 1.0.0.");
    }

    const fullText = String(text.textDe || text.text || "").trim();
    if (!fullText) throw new Error("النص الألماني textDe غير موجود في " + (text.id || "نص بدون id") + ".");
    const notes = Array.isArray(text.sentenceNotes) ? text.sentenceNotes : [];
    const notedSentences = notes.map(note => String(note?.sentenceDe || "").trim()).filter(Boolean);
    const sentences = notedSentences.length ? notedSentences : (fullText.match(/[^.!?]+[.!?]?/g) || []).map(value => value.trim()).filter(Boolean);

    const oldVocabulary = Array.isArray(text.vocabulary) ? text.vocabulary : [];
    const oldQuiz = Array.isArray(text.quiz) ? text.quiz : [];
    const mainDe = text.main_de || text.mainDe || topic?.titleDe || "";
    const mainAr = text.main_ar || text.mainAr || topic?.titleAr || "";
    const subDe = text.sub_de || text.subDe || text.subtopicTitleDe || "";
    const subAr = text.sub_ar || text.subAr || text.subtopicTitleAr || "";

    return {
      __legacyImport:true,
      schema_version:"1.0.0",
      id:text.id,
      title:{de:text.titleDe || text.title?.de || "",ar:text.titleAr || text.title?.ar || ""},
      subtitle_ar:text.subtitleAr || "",
      level:{text:"B1",explanation:"A1"},
      source:{source_items:[]},
      category:{main_de:mainDe,main_ar:mainAr,sub_de:subDe,sub_ar:subAr},
      text:{full_text:fullText,sentences},
      translation:String(text.translationAr || text.translation || ""),
      sentence_analysis:notes.length ? notes.map(note=>({
        original:String(note.sentenceDe || ""),
        translation_ar:String(note.explanationAr || ""),
        key_items:[],
        new_examples:[]
      })) : sentences.map(sentence=>({original:sentence,translation_ar:"",key_items:[],new_examples:[]})),
      adjective_analysis:[],
      grammar:[],
      redemittel:[],
      vocabulary:{
        items:oldVocabulary.map(item=>({
          word:item.de || item.word || "",
          meaning_ar:item.ar || item.meaning_ar || "",
          word_type:item.type || item.word_type || ""
        })),
        word_relations:[]
      },
      quiz:oldQuiz.map(question=>{
        const options=Array.isArray(question.options) ? question.options.map(option=>String(option)) : [];
        const rawAnswer=question.correctAnswer ?? question.correct_answer;
        const answer=typeof rawAnswer==="number" ? (options[rawAnswer] ?? "") : String(rawAnswer ?? "");
        return {
          question:question.question || question.questionDe || "",
          options,
          correct_answer:answer,
          explanation_ar:question.explanationAr || question.explanation_ar || question.explanation || ""
        };
      })
    };
  }

  function parsePayload() {
    const raw = JSON.parse($("lesetexteJson").value);
    if (Array.isArray(raw)) return raw;
    if (raw && raw.type === "deutsch-lesetexte-import" && Array.isArray(raw.lessons)) return raw.lessons;
    if (raw && Array.isArray(raw.lessons)) return raw.lessons;
    if (raw && raw.type === "lesetexte-import" && Array.isArray(raw.topics)) {
      return raw.topics.flatMap(topic => {
        if (!Array.isArray(topic.texts)) throw new Error("قائمة texts غير موجودة داخل الموضوع " + (topic.titleDe || topic.id || "") + ".");
        return topic.texts.map(text => normalizeLegacyLesson(text, topic));
      });
    }
    return [raw];
  }

  async function validateImport() {
    const status = $("lesetexteStatus");
    try {
      if (!/^b1/i.test(String(window.SITE_CONFIG?.ID || ""))) {
        throw new Error("استيراد محتوى B1 متاح من Admin موقع B1 فقط؛ محتوى A1 وA2 مؤجل حاليًا.");
      }
      const catalog = await loadCatalog();
      const lessons = parsePayload();
      if (!lessons.length) throw new Error("ملف JSON لا يحتوي على نصوص.");
      const ids = new Set();
      pendingImport = lessons.map(lesson => {
        const result = validateLesson(lesson, catalog);
        if (ids.has(lesson.id)) throw new Error("معرّف نص مكرر داخل الملف: "+lesson.id);
        ids.add(lesson.id);
        return {...result, text:mapLesson(result)};
      });
      status.dataset.valid = "1";
      status.textContent = "تم التحقق بنجاح: "+pendingImport.length+" نص. التصنيف التلقائي:";
      const summary = document.createElement("div");
      summary.className = "mt-2 space-y-1";
      summary.innerHTML = pendingImport.map(item =>
        '<div class="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 p-2">'+
        '<b dir="ltr">'+esc(item.lesson.title.de)+'</b>'+
        '<span class="block text-xs">'+esc(item.category.mainDe)+" / "+esc(item.category.subDe)+'</span></div>'
      ).join("");
      status.appendChild(summary);
      return pendingImport;
    } catch (error) {
      pendingImport = [];
      status.dataset.valid = "0";
      status.textContent = "خطأ في الملف: "+error.message;
      return null;
    }
  }

  async function saveImport() {
    const items = await validateImport();
    if (!items) return;
    const status = $("lesetexteStatus");
    try {
      const response = await fetch(INDEX, {cache:"no-cache"});
      if (!response.ok) throw new Error("تعذر تحميل فهرس Lesetexte الحالي.");
      const index = await response.json();
      if (index.type !== "lesetexte-index" || !Array.isArray(index.topics)) {
        throw new Error("فهرس Lesetexte الحالي غير صالح؛ لم يتم تغيير أي بيانات.");
      }

      const groups = new Map();
      for (const item of items) {
        const topicId = "thema-"+item.category.subId;
        if (!groups.has(topicId)) groups.set(topicId, {category:item.category,items:[]});
        groups.get(topicId).items.push(item);
      }

      const writes = new Map();
      for (const [topicId, group] of groups) {
        const category = group.category;
        const meta = index.topics.find(topic => topic.id === topicId);
        const path = meta?.path || ("data/lesetexte/topics/"+topicId+".json");
        const oldResponse = await fetch(path, {cache:"no-cache"});
        let data;
        if (oldResponse.ok) {
          data = await oldResponse.json();
          if (data.topicId !== topicId || !Array.isArray(data.texts)) {
            throw new Error("ملف الموضوع الحالي غير صالح: "+category.subDe);
          }
        } else if (oldResponse.status === 404 && !meta) {
          data = {schemaVersion:1,topicId,titleDe:category.subDe,titleAr:category.subAr,category:{
            mainId:category.mainId,mainDe:category.mainDe,mainAr:category.mainAr,
            subId:category.subId,subDe:category.subDe,subAr:category.subAr
          },texts:[]};
        } else {
          throw new Error("تعذر قراءة ملف الموضوع "+category.subDe+"؛ أوقفنا الحفظ لحماية البيانات.");
        }

        const known = new Set(data.texts.map(text => text.id));
        for (const item of group.items) {
          if (known.has(item.text.id)) throw new Error("النص موجود بالفعل ولن يتم استبداله: "+item.text.id);
          data.texts.push(item.text);
          known.add(item.text.id);
        }
        data.titleDe = category.subDe;
        data.titleAr = category.subAr || data.titleAr || "";
        data.category = {
          mainId:category.mainId,mainDe:category.mainDe,mainAr:category.mainAr,
          subId:category.subId,subDe:category.subDe,subAr:category.subAr
        };
        writes.set(path, JSON.stringify(data,null,2));

        const nextMeta = {
          id:topicId,
          titleDe:category.subDe,
          titleAr:category.subAr || "",
          textCount:data.texts.length,
          path,
          mainTopicId:category.mainId,
          mainTitleDe:category.mainDe,
          mainTitleAr:category.mainAr,
          subtopicId:category.subId,
          subtopicTitleDe:category.subDe,
          subtopicTitleAr:category.subAr || ""
        };
        if (meta) Object.assign(meta,nextMeta);
        else index.topics.push(nextMeta);
      }

      index.topics.sort((a,b) => {
        const aKey = a.mainTopicId && a.subtopicId ? a.mainTopicId+"-"+a.subtopicId : "zz-"+a.id;
        const bKey = b.mainTopicId && b.subtopicId ? b.mainTopicId+"-"+b.subtopicId : "zz-"+b.id;
        return aKey.localeCompare(bKey);
      });
      writes.set(INDEX, JSON.stringify(index,null,2));

      if (!window.SPEKTRUM_GH_SYNC?.saveFiles) throw new Error("آلية الحفظ على GitHub غير جاهزة.");
      await window.SPEKTRUM_GH_SYNC.saveFiles(Array.from(writes, ([path,content])=>({path,content})));
      status.dataset.valid = "1";
      status.textContent = "تم استيراد "+items.length+" نص بنجاح، وتصنيفها تلقائيًا وحفظها على GitHub. صفحة الإدارة ما زالت مفتوحة؛ المحتوى الجديد سيظهر بعد تحديث عرض Lesetexte لاحقًا.";
    } catch (error) {
      status.dataset.valid = "0";
      status.textContent = "فشل الاستيراد: "+error.message;
    }
  }

  async function loadB1Index() {
    if (b1IndexCache) return b1IndexCache;
    const response = await fetch(B1_INDEX, {cache:"no-cache"});
    if (!response.ok) throw new Error("تعذر تحميل فهرس B1 Inhaltsverzeichnis.");
    const data = await response.json();
    if (data.type !== "spektrum-b1-book-index" || !Array.isArray(data.chapters) || data.chapters.length !== 12) {
      throw new Error("ملف فهرس B1 غير صالح.");
    }
    b1IndexCache = data;
    return data;
  }

  function renderB1Index(query) {
    const host = $("leseB1IndexContent");
    if (!host || !b1IndexCache) return;
    const q = String(query || "").trim().toLocaleLowerCase();
    const html = b1IndexCache.chapters.map(chapter => {
      const sections = chapter.sections.map(section => {
        const matchedItems = section.items.filter(item => !q || (section.title+" "+item).toLocaleLowerCase().includes(q));
        const titleMatches = !q || section.title.toLocaleLowerCase().includes(q);
        if (q && !titleMatches && !matchedItems.length) return "";
        const visibleItems = q && !titleMatches ? matchedItems : section.items;
        return '<details class="rounded-xl border border-slate-200 dark:border-slate-700 p-3" '+(q?"open":"")+'>'+
          '<summary class="cursor-pointer font-bold text-sm">'+esc(section.title)+' <span class="text-xs text-slate-500">('+section.items.length+')</span></summary>'+
          '<ul class="mt-2 space-y-1.5 list-disc list-inside text-sm text-slate-700 dark:text-slate-300">'+
          visibleItems.map(item=>'<li dir="ltr" class="de-text leading-relaxed">'+esc(item)+'</li>').join("")+
          '</ul></details>';
      }).filter(Boolean).join("");
      if (q && !sections) return "";
      return '<details class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-3" '+(q?"open":"")+'>'+
        '<summary class="cursor-pointer flex justify-between gap-3 font-extrabold"><span dir="ltr">Kapitel '+chapter.number+': '+esc(chapter.title)+'</span><span class="text-xs text-slate-500">S. '+(chapter.page||"–")+' · '+chapter.sections.length+' Bereiche</span></summary>'+
        '<div class="mt-3 grid gap-2">'+sections+'</div></details>';
    }).filter(Boolean).join("");
    host.innerHTML = html || '<p class="p-4 text-center text-sm text-slate-500">لا توجد نتائج مطابقة.</p>';
  }

  async function openB1Index() {
    const modal = $("leseB1IndexModal");
    if (!modal) return;
    modal.classList.remove("hidden");
    const host = $("leseB1IndexContent");
    host.innerHTML = '<p class="p-6 text-center">جاري تحميل الفهرس...</p>';
    try {
      const data = await loadB1Index();
      const phraseTotal = data.chapters.reduce((n,c)=>n+c.sections.reduce((m,s)=>m+s.items.length,0),0);
      $("leseB1IndexMeta").textContent = "12 Kapitel · "+data.chapters.reduce((n,c)=>n+c.sections.length,0)+" Themen · "+phraseTotal+" Lernziele, Themen und Strukturen";
      renderB1Index($("leseB1IndexSearch").value);
    } catch (error) {
      host.innerHTML = '<p class="p-4 rounded-xl bg-red-50 text-red-700">'+esc(error.message)+'</p>';
    }
  }

  function installB1IndexViewer(root) {
    if (!/^b1/i.test(String(window.SITE_CONFIG?.ID || "")) || !root || root.dataset.b1IndexInstalled === "1") return;
    const title = root.querySelector("h1");
    const header = title?.parentElement || root;
    const button = document.createElement("button");
    button.type = "button";
    button.id = "openB1Inhaltsverzeichnis";
    button.className = "px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 text-xs font-bold";
    button.textContent = "B1 Inhaltsverzeichnis";
    button.addEventListener("click", openB1Index);
    header.appendChild(button);
    root.dataset.b1IndexInstalled = "1";
    if (document.getElementById("leseB1IndexModal")) return;
    const modal = document.createElement("div");
    modal.id = "leseB1IndexModal";
    modal.className = "hidden fixed inset-0 z-[70] bg-black/65 backdrop-blur-sm p-3 sm:p-6 flex items-center justify-center";
    modal.innerHTML = '<section class="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">'+
      '<header class="flex items-center justify-between gap-3 p-4 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">'+
      '<div><h2 class="font-extrabold text-lg">Spektrum Deutsch B1+ · Inhaltsverzeichnis</h2><p id="leseB1IndexMeta" class="text-xs text-slate-500 mt-1">Kapitel 1–12</p></div>'+
      '<button id="closeB1Inhaltsverzeichnis" type="button" class="w-9 h-9 rounded-lg border text-lg" aria-label="Schließen">×</button></header>'+
      '<div class="p-3 border-b border-slate-200 dark:border-slate-700"><input id="leseB1IndexSearch" type="search" placeholder="ابحث عن Kapitel أو موضوع أو عبارة..." class="w-full rounded-xl border p-3 bg-white dark:bg-slate-950 text-sm"></div>'+
      '<div id="leseB1IndexContent" class="p-3 sm:p-4 overflow-y-auto min-h-0 space-y-3"></div></section>';
    document.body.appendChild(modal);
    $("closeB1Inhaltsverzeichnis").addEventListener("click",()=>modal.classList.add("hidden"));
    modal.addEventListener("click",event=>{if(event.target===modal)modal.classList.add("hidden");});
    $("leseB1IndexSearch").addEventListener("input",event=>renderB1Index(event.target.value));
    document.addEventListener("keydown",event=>{if(event.key==="Escape")modal.classList.add("hidden");});
  }

  function enforceNoLessonSelection() {
    if ($("addContentType")?.value !== "lesetexte") return;
    ["addTargetChapterWrap","addPositionWrap"].forEach(id => {
      const element = $(id);
      if (element) {
        element.classList.add("hidden");
        element.style.display = "none";
        element.setAttribute("aria-hidden","true");
      }
    });
  }

  function install() {
    const select = $("addContentType");
    const pane = $("addPane_lesetexte");
    if (!select || !pane || pane.dataset.autoCategoryInstalled === "1") return;
    pane.dataset.autoCategoryInstalled = "1";

    pane.querySelector("#leseAdminNewTopic")?.remove();
    pane.querySelector("#leseAdminNewText")?.remove();
    const oldIntro = pane.querySelector("p");
    if (oldIntro) oldIntro.textContent = "ارفع ملف JSON الناتج من قالب B1. سيُقرأ Hauptthema وUnterthema تلقائيًا من الفهرس الموضوعي الأساسي، دون اختيار درس أو موضوع يدويًا.";

    const upload = $("lesetexteUpload");
    const validateButton = $("lesetexteValidate");
    if (validateButton) validateButton.textContent = "معاينة والتحقق من التصنيف";
    if (upload) upload.setAttribute("aria-label","رفع ملف JSON لمحتوى Lesetexte");

    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.id = "lesetexteImportSave";
    saveButton.className = "px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold";
    saveButton.textContent = "استيراد النصوص وحفظها";
    validateButton?.insertAdjacentElement("afterend",saveButton);
    saveButton.addEventListener("click",saveImport);

    const title = pane.querySelector("b");
    if (title) title.textContent = "إدارة Lesetexte";

    const originalToggle = window.toggleAddContentType;
    if (typeof originalToggle === "function" && !originalToggle.__lesetexteAutoCategory) {
      const wrappedToggle = function() {
        const result = originalToggle.apply(this,arguments);
        enforceNoLessonSelection();
        return result;
      };
      wrappedToggle.__lesetexteAutoCategory = true;
      window.toggleAddContentType = wrappedToggle;
    }
    select.addEventListener("change",enforceNoLessonSelection);
    const originalSubmit = window.submitAddContent;
    if (typeof originalSubmit === "function" && !originalSubmit.__lesetexteAutoCategory) {
      const wrappedSubmit = function() {
        if (select.value === "lesetexte") return saveImport();
        return originalSubmit.apply(this,arguments);
      };
      wrappedSubmit.__lesetexteAutoCategory = true;
      window.submitAddContent = wrappedSubmit;
    }

    document.addEventListener("click",event=>{
      if (event.target.closest("#lesetexteValidate")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        validateImport();
      }
    },true);
    document.addEventListener("change",event=>{
      if (event.target?.id !== "lesetexteUpload") return;
      event.stopImmediatePropagation();
      const file = event.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        $("lesetexteJson").value = String(reader.result || "");
        validateImport();
      };
      reader.onerror = () => {
        $("lesetexteStatus").textContent = "تعذر قراءة ملف JSON.";
        $("lesetexteStatus").dataset.valid = "0";
      };
      reader.readAsText(file);
    },true);

    enforceNoLessonSelection();
  }

  function onReady() {
    install();
    const findLesetexteRoot = () => { const viewport = document.querySelector("#contentViewport"); if (!viewport) return null; const root = viewport.querySelector(".lesetexte-root"); if (root) return root; const heading = viewport.querySelector("h1, h2"); return (heading && /lesetexte/i.test(heading.textContent || "")) || /lesetexte/i.test(viewport.textContent || "") ? viewport : null; };
    const installBookIndex = () => installB1IndexViewer(findLesetexteRoot());
    installBookIndex();
    setTimeout(install,0);
    setTimeout(installBookIndex,0);
    setTimeout(enforceNoLessonSelection,50);
    if (document.body && !window.__lesetexteAdminPaneObserver) {
      const observer = new MutationObserver(() => {
        const pane = document.getElementById("addPane_lesetexte");
        if (pane && pane.dataset.autoCategoryInstalled !== "1") install();
        installB1IndexViewer(findLesetexteRoot());
      });
      observer.observe(document.body, {childList:true,subtree:true});
      window.__lesetexteAdminPaneObserver = observer;
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",onReady,{once:true});
  else onReady();
})();