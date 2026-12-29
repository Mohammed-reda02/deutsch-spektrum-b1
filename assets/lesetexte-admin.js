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
    const simple = !!lesson.__plainTextImport;
    if (!simple && lesson.schema_version !== "1.0.0") throw new Error("schema_version يجب أن تكون 1.0.0.");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(lesson.id || ""))) throw new Error("معرّف النص غير صالح: "+(lesson.id || "بدون id"));
    if (!lesson.title || !lesson.title.de || !lesson.title.ar) throw new Error("العنوان الألماني والعربي مطلوبان في "+lesson.id+".");
    if (!lesson.level || lesson.level.text !== "B1" || lesson.level.explanation !== "A1") throw new Error("المحتوى المطلوب هنا B1 مع شرح عربي A1: "+lesson.id+".");
    if (!lesson.source || !Array.isArray(lesson.source.source_items)) throw new Error("بيانات المصدر source غير مكتملة في "+lesson.id+".");
    if (!lesson.text || !lesson.text.full_text || !Array.isArray(lesson.text.sentences) || (!simple && !lesson.__legacyImport && (lesson.text.sentences.length < 5 || lesson.text.sentences.length > 6)) || (lesson.__legacyImport && lesson.text.sentences.length < 1)) {
      throw new Error("النص يحتاج full_text و5–6 جمل في "+lesson.id+".");
    }
    if (typeof lesson.translation !== "string" || !lesson.translation.trim()) throw new Error("الترجمة الكاملة غير موجودة في "+lesson.id+".");
    if (!Array.isArray(lesson.sentence_analysis) || (!simple && lesson.sentence_analysis.length !== lesson.text.sentences.length)) {
      throw new Error("عدد تحليلات الجمل لا يطابق عدد جمل النص في "+lesson.id+".");
    }
    if (!simple) lesson.sentence_analysis.forEach((item, index) => {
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
    if (!Array.isArray(lesson.quiz) || (!simple && lesson.quiz.length !== 10)) throw new Error("كل نص يجب أن يحتوي على 10 أسئلة بالضبط: "+lesson.id+".");
    if (!simple) lesson.quiz.forEach((question, index) => {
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
    if (!simple && !lesson.__legacyImport && (!lesson.reading || !Array.isArray(lesson.reading.detail_questions) || lesson.reading.detail_questions.length < 3 || !Array.isArray(lesson.reading.context_clues))) {
      throw new Error("قسم Lesetraining غير مكتمل في "+lesson.id+".");
    }
    if (!simple && !lesson.__legacyImport && (!lesson.speaking || !Array.isArray(lesson.speaking.questions) || lesson.speaking.questions.length < 6 || lesson.speaking.questions.length > 8 ||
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

  function normalizePlainText(raw){
    const fields={},allowed=new Set(["ID","TITLE_DE","TITLE_AR","MAIN_DE","MAIN_AR","SUB_DE","SUB_AR","TEXT_DE","TRANSLATION_AR"]);
    let current="";
    String(raw||"").replace(/\r/g,"").split("\n").forEach(line=>{
      const match=line.match(/^\s*([A-Z_]+)\s*:\s*(.*)$/i);
      if(match&&allowed.has(match[1].toUpperCase())){
        current=match[1].toUpperCase();
        fields[current]=match[2]||"";
      }else if(current){
        fields[current]+=(fields[current]?"\n":"")+line;
      }else if(line.trim()){
        throw new Error("النص العادي لازم يستخدم قالب الحقول: ID وTITLE_DE وTITLE_AR وMAIN_DE وSUB_DE وTEXT_DE وTRANSLATION_AR.");
      }
    });
    const fullText=String(fields.TEXT_DE||"").trim();
    const titleDe=String(fields.TITLE_DE||"").trim();
    const titleAr=String(fields.TITLE_AR||"").trim();
    const sentences=(fullText.match(/[^.!?]+[.!?]+|[^.!?]+$/g)||[]).map(x=>x.trim()).filter(Boolean);
    if(!fields.ID||!titleDe||!titleAr||!fields.MAIN_DE||!fields.SUB_DE||!fullText||!String(fields.TRANSLATION_AR||"").trim()){
      throw new Error("أكمل الحقول المطلوبة في ملف TXT: ID وTITLE_DE وTITLE_AR وMAIN_DE وSUB_DE وTEXT_DE وTRANSLATION_AR.");
    }
    return {
      __plainTextImport:true,schema_version:"1.0.0",id:String(fields.ID).trim().toLowerCase(),
      title:{de:titleDe,ar:titleAr},subtitle_ar:"",
      category:{main_de:String(fields.MAIN_DE).trim(),main_ar:String(fields.MAIN_AR||"").trim(),sub_de:String(fields.SUB_DE).trim(),sub_ar:String(fields.SUB_AR||"").trim()},
      level:{text:"B1",explanation:"A1"},source:{source_items:[]},
      text:{full_text:fullText,sentences},translation:String(fields.TRANSLATION_AR).trim(),
      sentence_analysis:[],adjective_analysis:[],grammar:[],vocabulary:{items:[],word_relations:[]},redemittel:[],quiz:[],reading:null,speaking:null
    };
  }
  function normalizeMarkdownPayload(raw){
    let value=String(raw||"").replace(/\r/g,"").trim();
    const fenced=value.match(/```(?:json|javascript|js)?\s*([\s\S]*?)```/i);
    if(fenced&&/^[\s]*[\[{]/.test(fenced[1]))return fenced[1].trim();
    value=value.replace(/^```(?:markdown|md|text|txt)?\s*/i,"").replace(/\s*```$/i,"");
    value=value.replace(/^---\s*\n[\s\S]*?\n---\s*\n/,"");
    value=value.replace(/^\s{0,3}#{1,6}\s*/gm,"");
    value=value.replace(/\*\*([^*]+)\*\*/g,"$1").replace(/__([^_]+)__/g,"$1").replace(/`([^`]+)`/g,"$1");
    value=value.replace(/^\s*[-*+]\s+(?=[A-Z_]+\s*:)/gim,"");
    return value.trim();
  }
  function parsePayload(){
    const input=$("lesetexteSchemaJson")||$("lesetexteJson");
    const value=normalizeMarkdownPayload(String(input?.value||"").trim());
    if(!value)throw new Error("أدخل JSON أو نصًا منظمًا قبل التحقق.");
    if(!value.startsWith("{")&&!value.startsWith("["))return [normalizePlainText(value)];
    const raw=JSON.parse(value);
    if(Array.isArray(raw))return raw;
    if(raw&&raw.type==="deutsch-lesetexte-import"&&Array.isArray(raw.lessons))return raw.lessons;
    if(raw&&Array.isArray(raw.lessons))return raw.lessons;
    if(raw&&raw.type==="lesetexte-import"&&Array.isArray(raw.topics)){
      return raw.topics.flatMap(topic=>{
        if(!Array.isArray(topic.texts))throw new Error("قائمة texts غير موجودة داخل الموضوع "+(topic.titleDe||topic.id||"")+".");
        return topic.texts.map(text=>normalizeLegacyLesson(text,topic));
      });
    }
    return [raw];
  }

  async function validateImport() {
    const status = $("lesetexteSchemaStatus") || $("lesetexteStatus");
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
    const status = $("lesetexteSchemaStatus") || $("lesetexteStatus");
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
          if (data.topicId !== topicId) {
            throw new Error("ملف الموضوع الحالي غير صالح: "+category.subDe);
          }
        } else if (oldResponse.status === 404 && !meta) {
          data = {schemaVersion:1,topicId,titleDe:category.subDe,titleAr:category.subAr,category:{
            mainId:category.mainId,mainDe:category.mainDe,mainAr:category.mainAr,
            subId:category.subId,subDe:category.subDe,subAr:category.subAr
          },textFiles:[]};
        } else {
          throw new Error("تعذر قراءة ملف الموضوع "+category.subDe+"؛ أوقفنا الحفظ لحماية البيانات.");
        }

        const textFiles = Array.isArray(data.textFiles) ? data.textFiles.slice() : [];
        const known = new Set(textFiles.map(entry => entry?.id).filter(Boolean));

        // One-time compatibility migration: split any legacy embedded texts into files.
        if (Array.isArray(data.texts)) {
          for (const legacyText of data.texts) {
            if (!legacyText?.id) throw new Error("يوجد نص قديم بلا معرّف داخل "+category.subDe+".");
            if (known.has(legacyText.id)) throw new Error("تكرار معرّف نص داخل "+category.subDe+": "+legacyText.id);
            const legacyPath = "data/lesetexte/texts/"+legacyText.id+".json";
            writes.set(legacyPath, JSON.stringify(legacyText,null,2));
            textFiles.push({id:legacyText.id,path:legacyPath});
            known.add(legacyText.id);
          }
        }

        for (const item of group.items) {
          if (known.has(item.text.id)) throw new Error("النص موجود بالفعل ولن يتم استبداله: "+item.text.id);
          const textPath = "data/lesetexte/texts/"+item.text.id+".json";
          writes.set(textPath, JSON.stringify(item.text,null,2));
          textFiles.push({id:item.text.id,path:textPath});
          known.add(item.text.id);
        }

        data.schemaVersion = 1;
        data.topicId = topicId;
        data.titleDe = category.subDe;
        data.titleAr = category.subAr || data.titleAr || "";
        data.category = {
          mainId:category.mainId,mainDe:category.mainDe,mainAr:category.mainAr,
          subId:category.subId,subDe:category.subDe,subAr:category.subAr
        };
        data.textFiles = textFiles;
        delete data.texts;
        writes.set(path, JSON.stringify(data,null,2));

        const nextMeta = {
          id:topicId,
          titleDe:category.subDe,
          titleAr:category.subAr || "",
          textCount:textFiles.length,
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
      status.textContent = "تم استيراد "+items.length+" نص بنجاح. حُفظ كل نص في ملف مستقل، وتم تحديث ملفات الموضوع والفهرس المركزي ضمن دفعة واحدة.";
      window.LESETEXTE?.refreshIndex?.();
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

  async function openB1Index(){return window.LESETEXTE?.openBookIndex?.();}

  function installB1IndexViewer(){
    document.getElementById("leseB1IndexModal")?.remove();
    document.querySelectorAll("#openB1Inhaltsverzeichnis").forEach(node=>node.remove());
  }
function enforceNoLessonSelection(){
    const select=$("addContentType");
    if(select?.value!=="lesetexte")return;
    $("addTargetChapterWrap")?.classList.add("hidden");
    $("addPositionWrap")?.classList.add("hidden");
  }
  function install(){
    if(!/^b1/i.test(String(window.SITE_CONFIG?.ID||"")))return;
    const select=$("addContentType"),pane=$("addPane_lesetexte");
    if(!select||!pane||pane.dataset.v9ImporterInstalled==="1")return;
    const preserved=Array.from(pane.children).filter(child=>child.querySelector&&(
      child.querySelector("#leseAdminNewTopic")||child.querySelector("#leseAdminLoad")
    ));
    if(!preserved.some(child=>child.querySelector("#leseAdminLoad")))return;
    Array.from(pane.children).forEach(child=>{if(!preserved.includes(child))child.remove();});
    const firstManagementRow=preserved.find(child=>child.querySelector("#leseAdminNewTopic"))||preserved[0];
    const section=document.createElement("section");
    section.id="lesetexteV9Importer";
    section.className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3";
    section.innerHTML='<div><b>إضافة نص مستقل — Lesetexte</b><p class="text-xs text-slate-500 mt-1">ارفع JSON أو MD يحتويان على التحليل والمفردات والأسئلة، أو TXT/MD منظم لإضافة النص والترجمة فقط. لا تختار درسًا؛ التصنيف يتم تلقائيًا من MAIN_DE وSUB_DE.</p></div><div class="flex flex-wrap items-center gap-2"><label class="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"><i class="fa-solid fa-upload mr-1"></i>اختيار JSON / MD / TXT<input id="lesetexteSchemaUpload" type="file" accept=".json,.md,.txt,application/json,text/markdown,text/plain" class="hidden"></label><button type="button" id="lesetexteSchemaTemplate" class="px-3 py-2 rounded-lg bg-slate-200 dark:bg-slate-700 text-xs font-bold">قالب TXT</button></div><textarea id="lesetexteSchemaJson" rows="12" dir="ltr" class="w-full p-3 rounded-xl border bg-slate-50 dark:bg-slate-900 font-mono text-xs" placeholder="الصق JSON حسب المخطط، أو Markdown/MD أو نص TXT منظمًا. ويمكن وضع JSON كامل داخل كتلة ```json في ملف MD."></textarea><div class="flex flex-wrap gap-2"><button type="button" id="lesetexteSchemaValidate" class="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold">معاينة والتحقق</button><button type="button" id="lesetexteSchemaSave" class="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold">استيراد وحفظ</button></div><div id="lesetexteSchemaStatus" class="text-xs" aria-live="polite"></div>';
    pane.insertBefore(section,firstManagementRow);
    pane.dataset.v9ImporterInstalled="1";
    $("lesetexteSchemaUpload").addEventListener("change",event=>{
      const file=event.target.files?.[0];if(!file)return;
      const reader=new FileReader();reader.onload=()=>{$("lesetexteSchemaJson").value=String(reader.result||"");validateImport();};reader.readAsText(file);
    });
    $("lesetexteSchemaValidate").addEventListener("click",validateImport);
    $("lesetexteSchemaSave").addEventListener("click",saveImport);
    $("lesetexteSchemaTemplate").addEventListener("click",()=>{
      $("lesetexteSchemaJson").value="ID: text-"+Date.now().toString(36)+"\\nTITLE_DE: Ein neuer Text\\nTITLE_AR: عنوان النص بالعربية\\nMAIN_DE: Person und Identität\\nMAIN_AR: الشخص والهوية\\nSUB_DE: Fragen und Antworten zur Person\\nSUB_AR: أسئلة وإجابات عن الشخص\\nTEXT_DE:\\nHier kommt der vollständige deutsche Text hin.\\nTRANSLATION_AR:\\nهنا الترجمة العربية الكاملة للنص.";
    });
    const originalToggle=window.toggleAddContentType;
    if(typeof originalToggle==="function"&&!originalToggle.__lesetexteV9Wrapped){
      const wrapped=function(){const result=originalToggle.apply(this,arguments);enforceNoLessonSelection();return result;};
      wrapped.__lesetexteV9Wrapped=true;window.toggleAddContentType=wrapped;
    }
    const originalSubmit=window.submitAddContent;
    if(typeof originalSubmit==="function"&&!originalSubmit.__lesetexteV9Wrapped){
      const wrapped=function(){if(select.value==="lesetexte"){saveImport();return;}return originalSubmit.apply(this,arguments);};
      wrapped.__lesetexteV9Wrapped=true;window.submitAddContent=wrapped;
    }
    if(select.value==="lesetexte"){pane.classList.remove("hidden");enforceNoLessonSelection();}
  }

  function onReady(){
    install();
    installB1IndexViewer();
    enforceNoLessonSelection();
    if(document.body&&!window.__lesetexteAdminPaneObserver){
      const observer=new MutationObserver(()=>{
        install();
        installB1IndexViewer();
        enforceNoLessonSelection();
      });
      observer.observe(document.body,{childList:true,subtree:true});
      window.__lesetexteAdminPaneObserver=observer;
    }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",onReady,{once:true});
  else onReady();
})();