(() => {
  "use strict";
  const INDEX="data/lesetexte/index.json",THEMENKATALOG="data/lesetexte/themenkatalog.json",B1_BOOK_INDEX="data/lesetexte/b1-inhaltsverzeichnis.json",$=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let indexData=null,topicData=null,currentText=null,quizSession=null,showAll=false,catalogData=null,b1IndexData=null;
  const state=()=>{const raw=window.PROGRESS_APP?.load?.()?.lesetexteState||{},attempts=raw.attempts&&typeof raw.attempts==="object"&&!Array.isArray(raw.attempts)?raw.attempts:{};return{...raw,completed:Array.isArray(raw.completed)?raw.completed.filter(x=>typeof x==="string"):[],bookmarks:Array.isArray(raw.bookmarks)?raw.bookmarks.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[],sentenceBookmarks:Array.isArray(raw.sentenceBookmarks)?raw.sentenceBookmarks.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[],attempts:Object.fromEntries(Object.entries(attempts).map(([key,value])=>[key,Array.isArray(value)?value.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[]]))};};
  function saveState(next){if(window.PROGRESS_APP?.saveLesetexteState)window.PROGRESS_APP.saveLesetexteState(next);else localStorage.setItem((window.SITE_CONFIG?.ID||"site")+"_LESETEXTE",JSON.stringify(next));}
  async function getIndex(force=false){if(indexData&&!force)return indexData;const r=await fetch(INDEX+(force?"?t="+Date.now():""),{cache:"no-cache"});if(!r.ok)throw Error("تعذر تحميل فهرس Lesetexte.");const d=await r.json();if(d.type!=="lesetexte-index"||!Array.isArray(d.topics))throw Error("صيغة فهرس Lesetexte غير صحيحة.");indexData=d;return d;}
  async function getCatalog(force=false){
    if(catalogData&&!force)return catalogData;
    const r=await fetch(THEMENKATALOG+(force?"?t="+Date.now():""),{cache:"no-cache"});
    if(!r.ok)throw Error("تعذر تحميل الفهرس الموضوعي الأساسي.");
    const d=await r.json();
    if(d.type!=="lesetexte-themenkatalog"||!Array.isArray(d.mainTopics))throw Error("صيغة الفهرس الموضوعي غير صحيحة.");
    catalogData=d;return d;
  }
  function normalizeCategoryName(value){
    return String(value||"").normalize("NFKC").replace(/^\s*\d+(?:\.\d+)?\.?\s*/,"").trim().replace(/\s+/g," ").toLocaleLowerCase("de");
  }
  function resolveThemenkatalogCategory(catalog,category){
    const mainName=normalizeCategoryName(category?.main_de),subName=normalizeCategoryName(category?.sub_de);
    const main=catalog.mainTopics.find(x=>normalizeCategoryName(x.titleDe)===mainName);
    if(!main)throw Error("الموضوع الرئيسي غير موجود في الفهرس: "+(category?.main_de||"غير محدد"));
    const sub=main.subtopics.find(x=>normalizeCategoryName(x.titleDe)===subName);
    if(!sub)throw Error("الموضوع الفرعي غير موجود تحت "+main.titleDe+": "+(category?.sub_de||"غير محدد"));
    return {main,sub};
  }
  async function getTopic(meta){if(topicData?.topicId===meta.id)return topicData;const r=await fetch(meta.path||("data/lesetexte/topics/"+meta.id+".json"),{cache:"no-cache"});if(!r.ok)throw Error("تعذر تحميل الموضوع.");const d=await r.json();if(d.topicId!==meta.id||!Array.isArray(d.texts))throw Error("ملف الموضوع غير صالح.");topicData=d;return d;}
  function shell(html){const el=$("contentViewport");if(el)el.innerHTML='<section class="space-y-4 lesetexte-root">'+html+'</section>';}
  function heading(title,back=""){return '<div class="flex items-center justify-between gap-3 flex-wrap"><h1 class="text-2xl font-extrabold de-text">'+esc(title)+'</h1>'+(back?'<button onclick="'+back+'" class="px-3 py-2 rounded-xl border text-sm">رجوع</button>':"")+'</div>';}

  function renderThemenkatalog(catalog,index){
    const byId=new Map((index.topics||[]).map(t=>[t.id,t]));
    const subCount=(catalog.mainTopics||[]).reduce((n,m)=>n+(m.subtopics||[]).length,0);
    const groups=catalog.mainTopics.map(main=>{
      const available=(main.subtopics||[]).filter(sub=>byId.has(sub.id)).length;
      const subs=main.subtopics.map(sub=>{
        const meta=byId.get(sub.id),count=Number(meta?.textCount)||0,disabled=!meta||count===0;
        const action=disabled?'disabled aria-disabled="true"':'onclick="LESETEXTE.openTopic(&quot;'+esc(sub.id)+'&quot;)"';
        const ar=sub.titleAr||meta?.titleAr||"";
        return '<button type="button" '+action+' class="w-full flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 p-3 text-right '+(disabled?'opacity-50 cursor-not-allowed bg-slate-50 dark:bg-slate-900/40':'bg-white dark:bg-slate-800 hover:border-brand-500')+'"><span class="min-w-0"><span class="block de-text text-sm font-bold" dir="ltr">'+esc(sub.titleDe)+'</span>'+(ar?'<span class="block ar-text text-xs text-slate-500 mt-1">'+esc(ar)+'</span>':'')+'</span><span class="shrink-0 text-[11px] font-bold text-slate-500">'+(count?count+' نص':'لا توجد نصوص')+'</span></button>';
      }).join("");
      return '<details class="rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800"><summary class="cursor-pointer list-none flex items-center justify-between gap-3 p-4"><span><b class="de-text block" dir="ltr">'+esc(main.order+'. '+main.titleDe)+'</b><span class="ar-text text-xs text-slate-500">'+esc(main.titleAr||"")+'</span></span><span class="text-xs text-slate-500">'+available+'/'+main.subtopics.length+' موضوع به نصوص</span></summary><div class="grid sm:grid-cols-2 gap-2 p-3 border-t border-slate-200 dark:border-slate-700">'+subs+'</div></details>';
    }).join("");
    return '<section class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 sm:p-5 space-y-3"><div><h2 class="text-lg font-extrabold">فهرس Lesetexte</h2><p class="text-xs text-slate-500 mt-1">'+catalog.mainTopics.length+' Hauptthemen · '+subCount+' Unterthemen</p></div><div class="grid gap-2">'+groups+'</div></section>';
  }
  async function render(){
    shell('<p class="p-8 text-center">جاري تحميل الفهرس الموضوعي...</p>');
    try{
      const [idx,catalog]=await Promise.all([getIndex(),getCatalog()]);
      shell(heading("Lesetexte")+renderThemenkatalog(catalog,idx));
    }catch(e){shell(heading("Lesetexte")+'<p class="p-5 rounded-xl bg-red-50 text-red-700">'+esc(e.message)+'</p>');}
  }
  async function openTopic(id){
    const meta=(await getIndex()).topics.find(t=>t.id===id);if(!meta)return;
    const d=await getTopic(meta),s=state();
    const cards=d.texts.map(t=>{const done=s.completed.includes(id+":"+t.id);return '<button onclick="LESETEXTE.openText(\''+esc(id)+'\',\''+esc(t.id)+'\')" class="text-right p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"><b class="de-text">'+esc(t.titleDe||t.id)+'</b><span class="float-left">'+(done?"✓":"›")+'</span><p class="ar-text text-sm text-slate-500 mt-1">'+esc(t.titleAr||"")+'</p></button>';}).join("");
    shell(heading(d.titleDe||meta.titleDe,'LESETEXTE.render()')+'<button onclick="LESETEXTE.printTopic(\''+esc(id)+'\')" class="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs">طباعة كل نصوص الموضوع</button><div class="grid sm:grid-cols-2 gap-3">'+cards+'</div>');
  }
  function trans(ar,id){return ar?'<div data-lese-trans="'+esc(id)+'" class="'+(showAll?"":"hidden ")+'ar-text text-sm text-slate-500 dark:text-slate-400 mt-2">'+esc(ar)+'</div>':"";}
  function renderBlock(b,i){
    const id=b.id||("block-"+i),type=b.type||"paragraph",card="p-4 sm:p-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 break-inside-avoid";
    const headingText=title=>title?'<h3 class="font-extrabold text-base mb-3">'+esc(title)+'</h3>':"";
    const transButton=key=>'<button aria-label="إظهار الترجمة" title="إظهار/إخفاء الترجمة" onclick="LESETEXTE.toggleOne(\''+esc(key)+'\')" class="w-8 h-8 rounded-lg border shrink-0"><i class="fa-solid fa-language"></i></button>';
    const transText=(value,key)=>value?'<div data-lese-trans="'+esc(key)+'" class="ar-text text-sm text-slate-500 dark:text-slate-400 mt-2 '+(showAll?"":"hidden")+'">'+esc(value)+'</div>':"";
    if(type==="vocabulary"||type==="vocab"){
      const words=b.words||b.items||[],hasGermanMeaning=words.some(w=>w.meaningDe);
      const rows=words.map(w=>{
        const verbForms=w.verbForms||{},verbProps=w.verbProperties||{};
        const details=[w.article,w.wordType,w.genus,w.plural?("Plural: "+w.plural):"",verbForms.praeteritum?("Präteritum: "+verbForms.praeteritum):"",verbForms.partizip_ii?("Partizip II: "+verbForms.partizip_ii):"",w.levelSource?.length?("Quelle: "+w.levelSource.join(", ")):""].filter(Boolean).join(" · ");
        const usage=[w.usageNote,verbProps.caseRequirement,verbProps.preposition].filter(Boolean).join(" · ");
        return '<tr class="border-b border-slate-200 dark:border-slate-700"><td class="p-2"><div class="de-text font-bold" dir="ltr">'+esc(w.word)+'</div><div class="text-xs text-slate-500">'+esc(details)+'</div></td>'+(hasGermanMeaning?'<td class="p-2">'+esc(w.meaningDe||"")+'</td>':'')+'<td class="p-2"><div data-lese-trans="'+esc(id)+'-vocab" class="ar-text '+(showAll?"":"hidden")+'">'+esc(w.meaningAr||w.ar||"")+'</div></td><td class="p-2"><span dir="ltr" class="de-text">'+esc(w.exampleDe||"")+'</span><div data-lese-trans="'+esc(id)+'-vocab" class="ar-text text-xs text-slate-500 '+(showAll?"":"hidden")+'">'+esc(w.exampleAr||"")+'</div><div class="text-xs text-slate-500 mt-1">'+esc(usage)+'</div></td></tr>';
      }).join("");
      const relations=(b.wordRelations||[]).map(r=>{
        const entries=(r.entries||[]).map(x=>'<li class="py-2 border-t border-slate-200 dark:border-slate-700"><b class="de-text" dir="ltr">'+esc(x.word)+'</b><span class="ar-text text-sm"> — '+esc(x.meaningAr||"")+'</span>'+(x.distinctionAr?'<p class="text-xs text-slate-500 mt-1">'+esc(x.distinctionAr)+'</p>':'')+(x.exampleDe?'<p class="de-text text-sm mt-1" dir="ltr">'+esc(x.exampleDe)+'</p>':'')+(x.exampleAr?'<p class="ar-text text-xs">'+esc(x.exampleAr)+'</p>':'')+'</li>').join("");
        return '<details class="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><summary class="cursor-pointer text-sm font-bold">'+esc(r.type)+' — <span class="de-text" dir="ltr">'+esc(r.headword)+'</span></summary><ul class="mt-2">'+entries+'</ul></details>';
      }).join("");
      const headers='<thead><tr><th class="p-2">الكلمة / النوع</th>'+(hasGermanMeaning?'<th class="p-2">المعنى بالألمانية</th>':'')+'<th class="p-2">المعنى بالعربية</th><th class="p-2">ملاحظات الاستخدام</th></tr></thead>';
      return '<section class="lese-vocab-block '+card+'">'+headingText(b.title||"Wortschatz • المفردات")+'<button title="إظهار/إخفاء ترجمة المفردات" onclick="LESETEXTE.toggleOne(this.dataset.translation)" data-translation="'+esc(id)+'-vocab" class="w-8 h-8 rounded-lg border mb-2"><i class="fa-solid fa-language"></i></button><div class="overflow-x-auto"><table class="w-full text-sm">'+headers+'<tbody>'+rows+'</tbody></table></div>'+(relations?'<div class="mt-4 space-y-2"><h4 class="font-bold text-sm">Wortbeziehungen • علاقات الكلمات</h4>'+relations+'</div>':'')+'</section>';
    }
    if(type==="sentence_analysis"){
      const examples=(b.newExamples||[]).map((x,n)=>'<div class="mt-3 rounded-xl bg-slate-50 dark:bg-slate-900 p-3"><p class="de-text" dir="ltr">'+esc(x.de)+'</p><p class="ar-text text-sm text-slate-500">'+esc(x.ar)+'</p><p class="text-xs text-brand-700 dark:text-amber-300 mt-1">'+esc(x.focus)+'</p></div>').join("");
      return '<section class="'+card+'">'+headingText(b.title||("Satz für Satz • الجملة "+(i+1)))+'<div class="flex items-start gap-2"><p class="de-text text-lg font-semibold leading-relaxed flex-1" dir="ltr" lang="de">'+esc(b.sentenceDe||"")+'</p>'+(b.translationAr?transButton(id+"-translation"):"")+'</div>'+transText(b.translationAr,id+"-translation")+(b.keyItems?.length?'<div class="mt-3"><b class="text-sm">كلمات مهمة</b><ul class="list-disc list-inside text-sm mt-1 space-y-1">'+b.keyItems.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul></div>':"")+examples+'</section>';
    }
    if(type==="adjective_analysis"){
      const rows=(b.items||[]).map(x=>'<tr class="border-b border-slate-200 dark:border-slate-700"><td class="p-2 de-text font-bold" dir="ltr">'+esc(x.surfaceForm)+'</td><td class="p-2">'+esc(x.meaningAr)+'</td><td class="p-2">'+esc(x.noun)+' · '+esc(x.genus)+' · '+esc(x.case)+'</td><td class="p-2">'+esc(x.article)+' / '+esc(x.declensionType)+' / '+esc(x.ending)+'</td><td class="p-2">'+esc(x.reasonAr)+' '+esc(x.usage)+'</td></tr>').join("");
      return '<section class="'+card+'">'+headingText(b.title||"Adjektivdeklination • تصريف الصفات")+(rows?'<div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr><th class="p-2">الصيغة</th><th class="p-2">المعنى</th><th class="p-2">الاسم والحالة</th><th class="p-2">نوع التصريف</th><th class="p-2">السبب</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<p class="text-sm text-slate-500">لا توجد صفات تحتاج إلى تحليل في هذا النص.</p>')+'</section>';
    }
    if(type==="grammar"&&Object.prototype.hasOwnProperty.call(b,"explanationAr")){
      return '<section class="'+card+'">'+headingText(b.title||b.nameDe||"Grammatik • القواعد")+'<p class="de-text font-bold" dir="ltr">'+esc(b.nameDe||"")+'</p><p class="ar-text text-sm mt-2">'+esc(b.explanationAr||"")+'</p><div class="mt-3 grid sm:grid-cols-2 gap-3 text-sm"><div><b>التركيب</b><p dir="ltr" class="de-text mt-1">'+esc(b.structure||"")+'</p></div><div><b>ترتيب الكلمات</b><p class="mt-1">'+esc(b.wordOrderAr||"")+'</p></div></div>'+(b.textExample?'<div class="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900"><b class="text-xs">من النص</b><p class="de-text mt-1" dir="ltr">'+esc(b.textExample)+'</p></div>':"")+(b.newExampleDe?'<div class="mt-2"><b class="text-xs">مثال جديد</b><p class="de-text" dir="ltr">'+esc(b.newExampleDe)+'</p><p class="ar-text text-sm text-slate-500">'+esc(b.newExampleAr||"")+'</p></div>':"")+(b.commonMistake?'<p class="mt-3 text-sm text-amber-700 dark:text-amber-300"><b>خطأ شائع:</b> '+esc(b.commonMistake)+'</p>':"")+'</section>';
    }
    if(type==="redemittel"&&Array.isArray(b.items)){
      const items=(b.items||[]).map(x=>'<div class="rounded-xl bg-slate-50 dark:bg-slate-900 p-3"><p class="de-text font-bold" dir="ltr">'+esc(x.expressionDe)+'</p><p class="ar-text text-sm">'+esc(x.meaningAr)+'</p><p class="text-xs text-slate-500 mt-1">'+esc(x.whenToUseAr)+'</p><p class="de-text mt-2" dir="ltr">'+esc(x.exampleDe)+'</p><p class="ar-text text-sm text-slate-500">'+esc(x.exampleAr)+'</p></div>').join("");
      return '<section class="'+card+'">'+headingText(b.title||"Redemittel • التعبيرات")+'<div class="space-y-2">'+items+'</div></section>';
    }
    if(type==="reading"){
      const questions=(b.detailQuestions||[]).map((x,n)=>'<li>'+esc(x)+'</li>').join("");
      const clues=(b.contextClues||[]).map(x=>'<li><b dir="ltr" class="de-text">'+esc(x.word)+'</b> — '+esc(x.contextMeaningAr)+' <span class="text-slate-500">('+esc(x.clue)+')</span></li>').join("");
      return '<section class="'+card+'">'+headingText(b.title||"Lesetraining • فهم القراءة")+'<p class="ar-text">'+esc(b.mainIdea||"")+'</p><h4 class="font-bold text-sm mt-3">أسئلة فهم التفاصيل</h4><ol class="list-decimal list-inside text-sm space-y-1 mt-1">'+questions+'</ol>'+(clues?'<h4 class="font-bold text-sm mt-3">فهم الكلمات من السياق</h4><ul class="list-disc list-inside text-sm space-y-1 mt-1">'+clues+'</ul>':"")+'</section>';
    }
    if(type==="speaking"){
      const questions=(b.questions||[]).map(x=>'<li dir="ltr" class="de-text">'+esc(x)+'</li>').join("");
      const points=(b.requiredPoints||[]).map(x=>'<li>'+esc(x)+'</li>').join("");
      const phrases=(b.supportPhrases||[]).map(x=>'<li dir="ltr" class="de-text">'+esc(x)+'</li>').join("");
      return '<section class="'+card+'">'+headingText(b.title||"Sprechen • المحادثة")+'<ol class="list-decimal list-inside space-y-1 text-sm">'+questions+'</ol><div class="mt-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-900"><p class="de-text" dir="ltr">'+esc(b.instructionDe||"")+'</p><p class="ar-text text-sm mt-1">'+esc(b.instructionAr||"")+'</p><p class="text-xs text-slate-500 mt-2">المدة: '+esc(b.targetDuration||"")+'</p><ul class="list-disc list-inside text-sm mt-2">'+points+'</ul></div><h4 class="font-bold text-sm mt-3">عبارات مساعدة</h4><ul class="list-disc list-inside text-sm">'+phrases+'</ul></section>';
    }
    const de=b.de||b.textDe||b.sentenceDe||"",ar=b.ar||b.textAr||b.translation||"";
    return '<article class="'+card+'">'+headingText(b.title)+'<div class="flex gap-2 items-start"><div class="min-w-0 flex-1"><p class="de-text text-lg sm:text-xl font-semibold leading-relaxed" dir="ltr" lang="de">'+esc(de)+'</p>'+transText(ar,id)+(b.comment?'<div class="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-sm">'+esc(b.comment)+'</div>':"")+'</div>'+(ar?transButton(id):"")+'</div><button onclick="LESETEXTE.saveSentence(\''+esc(id)+'\')" class="mt-3 text-xs text-slate-500"><i class="fa-regular fa-bookmark"></i> حفظ الجملة</button></article>';
  }
  async function openText(topicId,textId){const meta=(await getIndex()).topics.find(t=>t.id===topicId);const d=await getTopic(meta);currentText=d.texts.find(t=>t.id===textId);if(!currentText)return;renderText();}
  function renderText(){const s=state(),key=topicData.topicId+":"+currentText.id,done=s.completed.includes(key),blocks=(currentText.blocks||[]).map(renderBlock).join("");shell(heading(currentText.titleDe||currentText.id,'LESETEXTE.openTopic(\''+esc(topicData.topicId)+'\')')+'<div class="flex flex-wrap gap-2"><button onclick="LESETEXTE.saveText()" class="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs">حفظ النص</button><button onclick="LESETEXTE.print()" class="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-700 text-xs">طباعة</button><button onclick="LESETEXTE.startQuiz()" class="px-3 py-2 rounded-lg bg-brand-700 text-white text-xs">ابدأ الاختبار</button></div>'+(currentText.introAr?'<p class="ar-text p-4 rounded-xl bg-slate-50 dark:bg-slate-900">'+esc(currentText.introAr)+'</p>':"")+'<div class="space-y-3">'+blocks+'</div><div class="p-4 rounded-xl border flex items-center justify-between"><b>إكمال النص</b><button onclick="LESETEXTE.complete()" class="px-4 py-2 rounded-lg '+(done?"bg-emerald-700 text-white":"bg-slate-100 dark:bg-slate-700")+'">'+(done?"مكتمل ✓":"تحديد كمكتمل")+'</button></div>');}
  function toggleOne(id){document.querySelectorAll('[data-lese-trans="'+CSS.escape(id)+'"]').forEach(el=>el.classList.toggle("hidden"));}
  function updateGlobalTranslationButton(){const btn=$("lesetexteSidebarTranslations");if(!btn)return;const label=showAll?"Übersetzung ausblenden":"Übersetzung anzeigen";btn.title=label;btn.setAttribute("aria-label",label);const text=btn.querySelector(".lesetexte-translation-label");if(text)text.textContent=label;}function setSidebarControl(active){const btn=$("lesetexteSidebarTranslations");if(!btn)return;btn.classList.toggle("hidden",!active);updateGlobalTranslationButton();}function toggleAll(){showAll=!showAll;document.querySelectorAll("[data-lese-trans]").forEach(el=>el.classList.toggle("hidden",!showAll));updateGlobalTranslationButton();if(currentText)renderText();}
  function complete(){const s=state(),k=topicData.topicId+":"+currentText.id,i=s.completed.indexOf(k);if(i<0)s.completed.push(k);else s.completed.splice(i,1);s.completedUpdatedAt=Date.now();saveState(s);renderText();}
  function saveText(){const s=state(),k=topicData.topicId+":"+currentText.id;if(!s.bookmarks.some(x=>x.key===k))s.bookmarks.push({key:k,topicId:topicData.topicId,textId:currentText.id,title:currentText.titleDe||currentText.id});saveState(s);window.showToast?.("تم حفظ النص.");}
  function saveSentence(id){const b=currentText.blocks.find((x,i)=>(x.id||"block-"+i)===id);if(!b)return;const s=state();if(!s.sentenceBookmarks.some(x=>x.blockId===id&&x.textId===currentText.id&&x.topicId===topicData.topicId))s.sentenceBookmarks.push({topicId:topicData.topicId,textId:currentText.id,blockId:id,sentence:b.de||b.textDe||b.sentenceDe||""});saveState(s);window.showToast?.("تم حفظ الجملة.");}
  function startQuiz(){const q=currentText.quiz||[];if(q.length!==10){window.showToast?.("الاختبار يجب أن يحتوي على 10 أسئلة بالضبط.");return;}quizSession={questions:q,index:0,correct:0,answers:[]};showQuestion();}
  function showQuestion(){
    const q=quizSession.questions[quizSession.index],n=quizSession.index,open=!!q.openQuestion||!(q.options||[]).length;
    if(open){
      shell(heading("اختبار: "+(currentText.titleDe||""),'LESETEXTE.renderText()')+'<p class="text-xs text-slate-500">السؤال '+(n+1)+' من 10</p><h2 class="text-lg font-extrabold de-text" dir="ltr">'+esc(q.questionDe||q.question||"")+'</h2>'+(q.questionAr?'<p class="ar-text text-sm text-slate-500">'+esc(q.questionAr)+'</p>':'')+'<textarea id="lese-open-answer" rows="4" class="w-full mt-4 p-3 rounded-xl border bg-white dark:bg-slate-800" placeholder="اكتب إجابتك هنا..."></textarea><div id="lese-feedback" class="mt-4"></div><button onclick="LESETEXTE.revealOpenAnswer()" class="mt-3 px-4 py-2 rounded-lg bg-brand-700 text-white text-xs">اعرض الإجابة والتفسير</button>');
      return;
    }
    const opts=(q.options||[]).map((o,i)=>'<button onclick="LESETEXTE.answer('+i+')" class="w-full text-right p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"><span class="de-text" dir="ltr">'+esc(typeof o==="string"?o:o.de||o.text||"")+'</span>'+(typeof o==="string"?"":'<span class="ar-text block text-sm text-slate-500">'+esc(o.ar||"")+'</span>')+'</button>').join("");
    shell(heading("اختبار: "+(currentText.titleDe||""),'LESETEXTE.renderText()')+'<p class="text-xs text-slate-500">السؤال '+(n+1)+' من 10</p><h2 class="text-lg font-extrabold de-text" dir="ltr">'+esc(q.questionDe||q.question||"")+'</h2>'+(q.questionAr?'<p class="ar-text text-sm text-slate-500">'+esc(q.questionAr)+'</p>':'')+'<div class="grid gap-2 mt-4">'+opts+'</div><div id="lese-feedback" class="mt-4"></div>');
  }
  function revealOpenAnswer(){
    if(!quizSession||quizSession.answers[quizSession.index]!==undefined)return;
    const q=quizSession.questions[quizSession.index],response=$("lese-open-answer")?.value.trim();
    if(!response){window.showToast?.("اكتب إجابتك أولًا.");return;}
    $("lese-feedback").innerHTML='<div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 border"><b>الإجابة النموذجية:</b><p class="de-text mt-2" dir="ltr">'+esc(q.correctAnswer||"")+'</p><p class="text-sm mt-2">'+esc(q.explanationAr||"")+'</p><p class="text-xs text-slate-500 mt-3">قيّم إجابتك بنفسك:</p><div class="flex flex-wrap gap-2 mt-2"><button onclick="LESETEXTE.markOpenAnswer(true)" class="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs">إجابتي صحيحة</button><button onclick="LESETEXTE.markOpenAnswer(false)" class="px-3 py-2 rounded-lg bg-red-600 text-white text-xs">إجابتي غير صحيحة</button></div></div>';
  }
  function markOpenAnswer(isCorrect){
    if(!quizSession||quizSession.answers[quizSession.index]!==undefined)return;
    quizSession.answers[quizSession.index]=isCorrect?"correct":"incorrect";
    if(isCorrect)quizSession.correct++;
    const q=quizSession.questions[quizSession.index];
    $("lese-feedback").innerHTML='<div class="p-4 rounded-xl '+(isCorrect?"bg-emerald-50 text-emerald-800":"bg-red-50 text-red-800")+'"><b>'+(isCorrect?"تم تسجيل إجابتك الصحيحة ✓":"تم تسجيل الإجابة غير الصحيحة")+'</b><p class="mt-2 text-sm">'+esc(q.explanationAr||"")+'</p><button onclick="LESETEXTE.next()" class="mt-3 px-4 py-2 rounded-lg bg-brand-700 text-white text-xs">'+(quizSession.index===9?"إنهاء":"السؤال التالي")+'</button></div>';
  }
  function answer(i){
    if(quizSession.answers[quizSession.index]!==undefined)return;
    const q=quizSession.questions[quizSession.index],correct=Number(q.correctIndex??q.correct??0),ok=i===correct;
    const correctOption=q.options[correct],correctLabel=typeof correctOption==="string"?correctOption:(correctOption?.de||correctOption?.text||"");
    const correctArabic=typeof correctOption==="string"?"":(correctOption?.ar||"");
    quizSession.answers[quizSession.index]=i;if(ok)quizSession.correct++;
    const explanation=q.explanationAr||q.explanationDe||q.explain||q.explanation||"";
    $("lese-feedback").innerHTML='<div class="p-4 rounded-xl '+(ok?"bg-emerald-50 text-emerald-800":"bg-red-50 text-red-800")+'"><b>'+(ok?"إجابة صحيحة ✓":"إجابة غير صحيحة")+'</b><p class="mt-2 text-sm"><strong>الإجابة الصحيحة:</strong> <span class="de-text" dir="ltr">'+esc(correctLabel)+'</span>'+(correctArabic?'<span class="ar-text block">'+esc(correctArabic)+'</span>':"")+'</p><p class="mt-2 text-sm">'+esc(explanation)+'</p><button onclick="LESETEXTE.next()" class="mt-3 px-4 py-2 rounded-lg bg-brand-700 text-white text-xs">'+(quizSession.index===9?"إنهاء":"السؤال التالي")+'</button></div>';
  }
  function next(){if(quizSession.index<9){quizSession.index++;showQuestion();return;}const s=state(),k=topicData.topicId+":"+currentText.id,correct=quizSession.correct;(s.attempts[k]||=[]).push({correct,total:10,percent:Math.round(correct*10),createdAt:Date.now()});saveState(s);const p=Math.round(correct*10);quizSession=null;shell(heading("نتيجة الاختبار",'LESETEXTE.renderText()')+'<div class="p-8 rounded-2xl bg-white dark:bg-slate-800 text-center border"><div class="text-5xl font-extrabold">'+p+'%</div><p class="mt-2">'+correct+' من 10</p><button onclick="LESETEXTE.startQuiz()" class="mt-4 px-4 py-2 rounded-lg bg-brand-700 text-white">إعادة الاختبار</button></div>');}
  function printHtml(html){
    const root=document.createElement("main");root.className="lese-print";root.innerHTML=html;root.querySelectorAll("button").forEach(b=>b.remove());
    const style=document.createElement("style");
    style.textContent='@page{size:A4 landscape;margin:9mm}body.lesetexte-printing>*:not(.lese-print){display:none!important}.lese-print{display:none;box-sizing:border-box;width:100%;font-family:Inter,Arial,sans-serif;color:#111}.lese-print .lese-print-block{break-inside:auto;page-break-inside:auto;margin:0 0 7px;border:1px solid #ddd;border-radius:7px;padding:8px}.lese-print article{break-inside:avoid;page-break-inside:avoid}.lese-print .lese-vocab-block{break-inside:auto!important;page-break-inside:auto!important}.lese-print p{orphans:3;widows:3}.lese-print .de-text{font-size:13pt}.lese-print .ar-text{font-size:9pt;color:#555!important}.lese-print table{width:100%;border-collapse:collapse;font-size:8pt;break-inside:auto;page-break-inside:auto}.lese-print thead{display:table-header-group}.lese-print tr,.lese-print th,.lese-print td{break-inside:avoid;page-break-inside:avoid}.lese-print td,.lese-print th{border:1px solid #ddd;padding:3px}.lese-print [data-lese-trans]{display:block!important}@media print{body.lesetexte-printing>.lese-print{display:block;column-count:3;column-gap:7mm;column-fill:balance}.lese-print,.lese-print *{color:#111!important;background-color:transparent!important;box-shadow:none!important}.lese-print .ar-text{color:#555!important}body.lesetexte-printing{font-family:Inter,Arial,sans-serif;color:#111}}';
    document.head.appendChild(style);document.body.appendChild(root);document.body.classList.add("lesetexte-printing");
    const cleanup=()=>{document.body.classList.remove("lesetexte-printing");root.remove();style.remove();window.removeEventListener("afterprint",cleanup);clearTimeout(cleanupTimer);};
    window.addEventListener("afterprint",cleanup);const cleanupTimer=setTimeout(cleanup,60000);window.print();
  }
  function printCurrent(){if(!currentText)return;const root=$("contentViewport").cloneNode(true);root.querySelectorAll("button").forEach(b=>b.remove());root.querySelectorAll("[data-lese-trans]").forEach(e=>e.classList.remove("hidden"));printHtml(root.innerHTML);}
  async function printTopic(id){const meta=(await getIndex()).topics.find(t=>t.id===id);if(!meta)return;const d=await getTopic(meta);const html=d.texts.map(t=>'<section class="lese-print-block"><h2 class="de-text text-xl font-extrabold mb-3">'+esc(t.titleDe||t.id)+'</h2>'+((t.blocks||[]).map(renderBlock).join(""))+'</section>').join("");printHtml(html);}
  async function renderProgressSummary(){
    const host=$("lesetexte-progress-card"),resultsHost=$("lesetexte-results-card");
    if(!host||!resultsHost)return;
    try{
      const idx=await getIndex(),s=state(),topicCards=[],resultGroups=[];
      let validCompleted=0;
      for(const meta of idx.topics){
        const d=await getTopic(meta),texts=d.texts||[];
        const done=texts.filter(t=>s.completed.includes(meta.id+":"+t.id)).length;
        validCompleted+=done;
        const textCards=texts.map(t=>{
          const key=meta.id+":"+t.id,complete=s.completed.includes(key),attempts=s.attempts[key]||[];
          const attemptCards=attempts.map((a,n)=>{
            const percent=Math.max(0,Math.min(100,Number(a.percent)||0));
            const date=a.createdAt?new Date(a.createdAt).toLocaleString("ar-EG"):"";
            return '<div class="rounded-lg bg-slate-50 dark:bg-slate-900/70 p-3"><div class="flex items-center justify-between gap-2 text-xs"><span>المحاولة '+(n+1)+(date?' • '+esc(date):"")+'</span><b>'+percent+'%</b></div><div class="mt-2 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden" role="img" aria-label="نتيجة المحاولة '+(n+1)+': '+percent+' بالمئة"><div class="h-full rounded-full bg-brand-600" style="width:'+percent+'%"></div></div><div class="mt-1 text-[11px] text-slate-500">'+(Number(a.correct)||0)+' من 10 إجابات صحيحة</div></div>';
          }).join("");
          if(attempts.length)resultGroups.push({topic:meta.titleDe||meta.id,title:t.titleDe||t.id,attempts});
          return '<div class="flex items-center justify-between gap-2 py-2 text-right border-t border-slate-200 dark:border-slate-700"><button onclick="LESETEXTE.openText(\''+esc(meta.id)+'\',\''+esc(t.id)+'\')" class="min-w-0 flex-1 text-right de-text text-sm">'+esc(t.titleDe||t.id)+'</button><span class="text-xs shrink-0 '+(complete?'text-emerald-600':'text-slate-400')+'">'+(complete?'مكتمل ✓':'لم يكتمل')+'</span></div>';
        }).join("");
        topicCards.push('<details class="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><summary class="cursor-pointer flex justify-between gap-2 font-bold"><span>'+esc(meta.titleDe||meta.id)+' <small class="ar-text text-slate-500">'+esc(meta.titleAr||"")+'</small></span><span class="text-xs">'+done+'/'+texts.length+'</span></summary><div class="mt-2">'+textCards+'</div></details>');
      }
      host.innerHTML='<div class="flex justify-between items-center gap-3"><h2 class="font-extrabold">Lesetexte • إكمال النصوص</h2><span class="text-xs text-slate-500">'+validCompleted+' نص مكتمل</span></div><div class="grid gap-2 mt-3">'+(topicCards.join("")||'<p class="text-sm text-slate-500">لا توجد موضوعات مضافة بعد.</p>')+'</div>';
      const savedTextHtml=s.bookmarks.length?s.bookmarks.map(b=>'<button onclick="LESETEXTE.openText(\''+esc(b.topicId)+'\',\''+esc(b.textId)+'\')" class="text-right p-3 rounded-xl border border-slate-200 dark:border-slate-700"><b class="de-text text-sm">'+esc(b.title||b.textId)+'</b></button>').join(""):'<p class="text-xs text-slate-500">لا توجد نصوص محفوظة.</p>';
      const savedSentenceHtml=s.sentenceBookmarks.length?s.sentenceBookmarks.map(b=>'<div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 text-sm"><p class="de-text" dir="ltr">'+esc(b.sentence||"")+'</p><small class="text-slate-500">'+esc(b.textId||"")+'</small></div>').join(""):'<p class="text-xs text-slate-500">لا توجد جمل محفوظة.</p>';
      host.insertAdjacentHTML("beforeend",'<div class="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700"><h3 class="font-bold mb-2">النصوص المحفوظة</h3><div class="grid sm:grid-cols-2 gap-2">'+savedTextHtml+'</div><h3 class="font-bold mt-4 mb-2">الجمل المحفوظة</h3><div class="grid gap-2">'+savedSentenceHtml+'</div></div>');
      const groupedHtml=resultGroups.map(group=>'<details class="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><summary class="cursor-pointer font-bold"><span>'+esc(group.topic)+'</span><span class="block mt-1 text-sm font-medium de-text">'+esc(group.title)+'</span><span class="block text-xs text-slate-500 mt-1">'+group.attempts.length+' محاولة</span></summary><div class="mt-3 grid gap-2">'+group.attempts.join("")+'</div></details>').join("");
      resultsHost.innerHTML='<h2 class="font-extrabold">Lesetexte Testergebnisse • نتائج الاختبارات</h2><p class="text-xs text-slate-500 mt-1">النتائج مرتبة حسب الموضوع ثم النص، وكل محاولة ظاهرة بشكل مستقل.</p><div class="mt-3 grid gap-2">'+(groupedHtml||'<p class="text-sm text-slate-500">لم يتم إجراء اختبارات Lesetexte بعد.</p>')+'</div>';
    }catch(e){host.textContent="تعذر تحميل تقدم Lesetexte.";resultsHost.textContent="تعذر تحميل نتائج Lesetexte.";}
  }
  async function loadAdminTopics(){
    const select=$("leseAdminTopic"),status=$("leseAdminStatus");if(!select)return;
    try{const d=await getIndex(true);select.innerHTML='<option value="">اختر الموضوع الفرعي</option>'+d.topics.map(t=>'<option value="'+esc(t.id)+'">'+esc(adminTopicLabel(t))+'</option>').join("");status.textContent="تم تحميل "+d.topics.length+" موضوع.";}catch(e){status.textContent=e.message;}
  }
  async function loadAdminTexts(){
    const topicId=$("leseAdminTopic")?.value,select=$("leseAdminText");if(!topicId||!select)return;
    const meta=(await getIndex()).topics.find(t=>t.id===topicId);topicData=await getTopic(meta);
    select.innerHTML='<option value="">اختر النص</option>'+topicData.texts.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.titleDe||t.id)+'</option>').join("");
    $("leseAdminEditor").value="";adminOriginalJson="";$("leseAdminVisual").innerHTML="";$("leseAdminStatus").textContent="تم تحميل "+topicData.texts.length+" نص.";
  }
  let adminOriginalJson="";
  function adminField(label,value,attrs){
    return '<label class="block space-y-1 text-xs"><span class="font-semibold text-slate-600 dark:text-slate-300">'+esc(label)+'</span><textarea '+attrs+' rows="2" class="w-full p-2 rounded-lg border bg-white dark:bg-slate-900 text-sm">'+esc(value||"")+'</textarea></label>';
  }
  function renderAdminForm(text){
    const root=$("leseAdminVisual");if(!root)return;
    const blocks=(text.blocks||[]).map((b,i)=>{
      const vocab=b.type==="vocabulary"||b.type==="vocab";
      if(vocab){
        const words=(b.words||b.items||[]).map((w,n)=>{
          const arKey=Object.prototype.hasOwnProperty.call(w,"meaningAr")?"meaningAr":"ar";
          return '<div class="grid sm:grid-cols-2 gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-700"><b class="sm:col-span-2 text-xs">كلمة '+(n+1)+'</b>'+adminField("الكلمة",w.word,'data-admin-word="'+n+'" data-admin-field="word"')+adminField("المعنى بالألمانية",w.meaningDe,'data-admin-word="'+n+'" data-admin-field="meaningDe"')+adminField("المعنى بالعربية",w[arKey],'data-admin-word="'+n+'" data-admin-field="'+arKey+'"')+adminField("مثال بالألمانية",w.exampleDe,'data-admin-word="'+n+'" data-admin-field="exampleDe"')+adminField("ترجمة المثال",w.exampleAr,'data-admin-word="'+n+'" data-admin-field="exampleAr"')+'</div>';
        }).join("");
        return '<section data-admin-block="'+i+'" class="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"><h4 class="font-bold text-sm">قسم مفردات '+(i+1)+'</h4>'+adminField("عنوان القسم",b.title,'data-admin-field="title"')+'<div class="grid gap-2">'+words+'</div></section>';
      }
      if(["sentence_analysis","adjective_analysis","grammar","redemittel","reading","speaking"].includes(b.type)){
        return '<section data-admin-block="'+i+'" class="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"><h4 class="font-bold text-sm">قسم '+esc(b.title||b.nameDe||b.type)+' — JSON</h4><p class="text-xs text-slate-500">حرّر بيانات هذا القسم مع الحفاظ على أسماء الحقول.</p><textarea data-admin-block-json="'+i+'" rows="10" dir="ltr" class="w-full p-3 rounded-lg border bg-slate-50 dark:bg-slate-900 font-mono text-xs">'+esc(JSON.stringify(b,null,2))+'</textarea></section>';
      }
      const deKey=Object.prototype.hasOwnProperty.call(b,"de")?"de":Object.prototype.hasOwnProperty.call(b,"textDe")?"textDe":"sentenceDe";
      const arKey=Object.prototype.hasOwnProperty.call(b,"ar")?"ar":Object.prototype.hasOwnProperty.call(b,"textAr")?"textAr":"translation";
      return '<section data-admin-block="'+i+'" class="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"><h4 class="font-bold text-sm">جزء النص '+(i+1)+'</h4>'+adminField("النص الألماني",b[deKey],'data-admin-field="'+deKey+'"')+adminField("الترجمة العربية",b[arKey],'data-admin-field="'+arKey+'"')+adminField("الشرح / الملاحظة",b.comment,'data-admin-field="comment"')+'</section>';
    }).join("");
    root.innerHTML='<div class="space-y-3">'+adminField("عنوان النص بالألمانية",text.titleDe,'data-admin-root-field="titleDe"')+adminField("عنوان النص بالعربية",text.titleAr,'data-admin-root-field="titleAr"')+adminField("مقدمة بالعربية",text.introAr,'data-admin-root-field="introAr"')+'<div class="space-y-2"><h4 class="font-bold text-sm">محتوى النص</h4>'+(blocks||'<p class="text-xs text-slate-500">لا توجد أجزاء في هذا النص.</p>')+'</div><details class="rounded-xl border border-slate-200 dark:border-slate-700 p-3"><summary class="cursor-pointer font-bold text-sm">تعديل أسئلة الاختبار (10 أسئلة) — محرر JSON</summary><p class="text-xs text-slate-500 my-2">يمكنك تعديل الأسئلة والاختيارات والتفسير هنا. حافظ على وجود 10 أسئلة بالضبط.</p><textarea id="leseAdminQuiz" rows="14" dir="ltr" class="w-full p-3 rounded-lg border bg-slate-50 dark:bg-slate-900 font-mono text-xs">'+esc(JSON.stringify(text.quiz||[],null,2))+'</textarea></details></div>';
    const toolbar=document.createElement("div");toolbar.className="flex flex-wrap gap-2";
    [["paragraph","+ إضافة فقرة"],["grammar","+ إضافة شرح قاعدة"],["redemittel","+ إضافة Redemittel"],["vocabulary","+ إضافة قسم مفردات"]].forEach(([type,label])=>{const button=document.createElement("button");button.type="button";button.className="px-3 py-2 rounded-lg border text-xs";button.textContent=label;button.addEventListener("click",()=>adminAddBlock(type));toolbar.appendChild(button);});
    root.prepend(toolbar);
    root.querySelectorAll("[data-admin-block]").forEach((section,index)=>{const button=document.createElement("button");button.type="button";button.className="text-xs text-red-600";button.textContent="حذف الجزء";button.addEventListener("click",()=>adminRemoveBlock(index));section.prepend(button);const block=adminDraft.blocks[index];if(block&&(block.type==="vocabulary"||block.type==="vocab")){const add=document.createElement("button");add.type="button";add.className="px-3 py-2 rounded-lg border text-xs";add.textContent="+ إضافة كلمة";add.addEventListener("click",()=>adminAddWord(index));section.appendChild(add);const seen=new Set();section.querySelectorAll("[data-admin-word]").forEach(field=>{const n=field.dataset.adminWord;if(seen.has(n))return;seen.add(n);const card=field.closest(".grid");if(!card)return;const del=document.createElement("button");del.type="button";del.className="text-xs text-red-600";del.textContent="حذف الكلمة";del.addEventListener("click",()=>adminRemoveWord(index,Number(n)));card.prepend(del);});}});

  }
  function collectAdminForm(base){
    const updated=JSON.parse(JSON.stringify(base)),root=$("leseAdminVisual");
    root.querySelectorAll("[data-admin-root-field]").forEach(el=>updated[el.dataset.adminRootField]=el.value);
    root.querySelectorAll("[data-admin-block-json]").forEach(el=>{const index=Number(el.dataset.adminBlockJson);updated.blocks[index]=JSON.parse(el.value);});
    root.querySelectorAll("[data-admin-field]:not([data-admin-word])").forEach(el=>{
      const b=updated.blocks[Number(el.closest("[data-admin-block]")?.dataset.adminBlock)];if(b)b[el.dataset.adminField]=el.value;
    });
    root.querySelectorAll("[data-admin-word][data-admin-field]").forEach(el=>{
      const b=updated.blocks[Number(el.closest("[data-admin-block]")?.dataset.adminBlock)];
      const words=b?.words||b?.items,w=words?.[Number(el.dataset.adminWord)];if(w)w[el.dataset.adminField]=el.value;
    });
    const quiz=$("leseAdminQuiz");if(quiz)updated.quiz=JSON.parse(quiz.value);
    return updated;
  }

  function adminAddBlock(type){
    const id=$("leseAdminText")?.value,base=topicData?.texts.find(t=>t.id===id);if(!base)return;
    try{const updated=collectAdminForm(base);updated.blocks=updated.blocks||[];
      const idSuffix=Date.now();
      if(type==="vocabulary")updated.blocks.push({id:"vocabulary-"+idSuffix,type:"vocabulary",title:"Wortschatz • المفردات",words:[]});
      else if(type==="grammar")updated.blocks.push({id:"grammar-"+idSuffix,type:"grammar",nameDe:"",explanationAr:"",structure:"",wordOrderAr:"",textExample:"",newExampleDe:"",newExampleAr:"",commonMistake:""});
      else if(type==="redemittel")updated.blocks.push({id:"redemittel-"+idSuffix,type:"redemittel",title:"Redemittel • التعبيرات",items:[]});
      else updated.blocks.push({id:(type||"paragraph")+"-"+idSuffix,type:type||"paragraph",de:"",ar:"",comment:""});
      topicData.texts[topicData.texts.findIndex(t=>t.id===id)]=updated;adminOriginalJson=JSON.stringify(updated,null,2);$("leseAdminEditor").value=adminOriginalJson;renderAdminForm(updated);
    }catch(e){$("leseAdminStatus").textContent="تعذر إضافة الجزء: "+e.message;}
  }
  function adminRemoveBlock(index){
    const id=$("leseAdminText")?.value,base=topicData?.texts.find(t=>t.id===id);if(!base||!confirm("هل تريد حذف هذا الجزء؟"))return;
    try{const updated=collectAdminForm(base);updated.blocks.splice(index,1);topicData.texts[topicData.texts.findIndex(t=>t.id===id)]=updated;adminOriginalJson=JSON.stringify(updated,null,2);$("leseAdminEditor").value=adminOriginalJson;renderAdminForm(updated);}
    catch(e){$("leseAdminStatus").textContent="تعذر حذف الجزء: "+e.message;}
  }
  function adminAddWord(blockIndex){
    const id=$("leseAdminText")?.value,base=topicData?.texts.find(t=>t.id===id);if(!base)return;
    try{const updated=collectAdminForm(base),block=updated.blocks[blockIndex];if(!block)return;const list=block.words||block.items||(block.words=[]);list.push({word:"",meaningDe:"",meaningAr:"",exampleDe:"",exampleAr:""});topicData.texts[topicData.texts.findIndex(t=>t.id===id)]=updated;adminOriginalJson=JSON.stringify(updated,null,2);$("leseAdminEditor").value=adminOriginalJson;renderAdminForm(updated);}catch(e){$("leseAdminStatus").textContent=e.message;}
  }
  function adminRemoveWord(blockIndex,wordIndex){
    const id=$("leseAdminText")?.value,base=topicData?.texts.find(t=>t.id===id);if(!base||!confirm("حذف هذه الكلمة؟"))return;
    try{const updated=collectAdminForm(base),block=updated.blocks[blockIndex],list=block?.words||block?.items;if(!list)return;list.splice(wordIndex,1);topicData.texts[topicData.texts.findIndex(t=>t.id===id)]=updated;adminOriginalJson=JSON.stringify(updated,null,2);$("leseAdminEditor").value=adminOriginalJson;renderAdminForm(updated);}catch(e){$("leseAdminStatus").textContent=e.message;}
  }
  function loadAdminTextEditor(){
    const id=$("leseAdminText")?.value,text=topicData?.texts.find(t=>t.id===id);
    const editor=$("leseAdminEditor");
    adminOriginalJson=text?JSON.stringify(text,null,2):"";
    if(editor)editor.value=adminOriginalJson;
    if(text)renderAdminForm(text);else $("leseAdminVisual").innerHTML="";
  }
  async function saveAdminText(){
    const topicId=$("leseAdminTopic")?.value,id=$("leseAdminText")?.value,status=$("leseAdminStatus");
    try{
      if(!topicId||!id)throw Error("اختر الموضوع والنص أولاً.");
      const editor=$("leseAdminEditor"),base=topicData?.texts.find(t=>t.id===id);
      if(!base)throw Error("النص غير موجود.");
      const updated=editor.value!==adminOriginalJson?JSON.parse(editor.value):collectAdminForm(base);
      if(updated.id!==id)throw Error("لا يمكن تغيير معرّف النص أثناء التعديل.");
      validateTextObject(updated);
      const i=topicData.texts.findIndex(t=>t.id===id);if(i<0)throw Error("النص غير موجود.");
      topicData.texts[i]=updated;
      const meta=(await getIndex()).topics.find(t=>t.id===topicId);
      if(!window.SPEKTRUM_GH_SYNC?.saveFiles)throw Error("آلية الحفظ على GitHub غير جاهزة.");
      await window.SPEKTRUM_GH_SYNC.saveFiles([{path:meta.path||"data/lesetexte/topics/"+topicId+".json",content:JSON.stringify(topicData,null,2)}]);
      adminOriginalJson=JSON.stringify(updated,null,2);editor.value=adminOriginalJson;renderAdminForm(updated);
      indexData=null;status.textContent="تم حفظ التعديل وإرساله إلى GitHub.";
    }catch(e){status.textContent="تعذر الحفظ: "+e.message;}
  }
  async function createAdminTopic(){
    const titleDe=prompt("اسم الموضوع بالألمانية:");if(!titleDe||!titleDe.trim())return;
    const titleAr=prompt("اسم الموضوع بالعربية:")||"";
    const id=prompt("معرّف الموضوع بالإنجليزية (مثال: familie):");if(!id)return;
    if(!/^[a-z0-9][a-z0-9_-]*$/i.test(id))return alert("استخدم حروفًا إنجليزية وأرقامًا وشرطة فقط.");
    const status=$("leseAdminStatus");
    try{const idx=await getIndex(true);if(idx.topics.some(t=>t.id===id))throw Error("المعرّف مستخدم بالفعل.");
      const path="data/lesetexte/topics/"+id+".json",data={schemaVersion:1,topicId:id,titleDe:titleDe.trim(),titleAr:titleAr.trim(),texts:[]};
      if(!window.SPEKTRUM_GH_SYNC?.saveFiles)throw Error("آلية الحفظ غير جاهزة.");
      idx.topics.push({id,titleDe:titleDe.trim(),titleAr:titleAr.trim(),textCount:0,path});
      await window.SPEKTRUM_GH_SYNC.saveFiles([{path,content:JSON.stringify(data,null,2)},{path:INDEX,content:JSON.stringify(idx,null,2)}]);
      indexData=null;topicData=null;await loadAdminTopics();$("leseAdminTopic").value=id;await loadAdminTexts();status.textContent="تم إنشاء الموضوع وحفظه.";
    }catch(e){status.textContent="تعذر إنشاء الموضوع: "+e.message;}
  }
  async function createAdminText(){
    const topicId=$("leseAdminTopic")?.value,status=$("leseAdminStatus");if(!topicId)return alert("اختر الموضوع أولاً.");
    const id=prompt("معرّف النص بالإنجليزية (مثال: mein-alltag):");if(!id)return;
    if(!/^[a-z0-9][a-z0-9_-]*$/i.test(id))return alert("استخدم حروفًا إنجليزية وأرقامًا وشرطة فقط.");
    const titleDe=prompt("عنوان النص بالألمانية:");if(!titleDe||!titleDe.trim())return;
    const titleAr=prompt("عنوان النص بالعربية:")||"";
    try{if(!topicData)await loadAdminTexts();if(topicData.texts.some(t=>t.id===id))throw Error("المعرّف موجود بالفعل.");
      const quiz=Array.from({length:10},(_,i)=>({questionDe:"اكتب السؤال "+(i+1),questionAr:"",options:[{de:"اختيار 1",ar:""},{de:"اختيار 2",ar:""}],correctIndex:0,explanationAr:"اكتب تفسير الإجابة"}));
      const item={id,titleDe:titleDe.trim(),titleAr:titleAr.trim(),introAr:"",blocks:[{id:"paragraph-1",type:"paragraph",de:"",ar:"",comment:""}],quiz};
      topicData.texts.push(item);const idx=await getIndex(true),meta=idx.topics.find(t=>t.id===topicId);if(!meta)throw Error("الموضوع غير موجود.");
      meta.textCount=topicData.texts.length;
      await window.SPEKTRUM_GH_SYNC.saveFiles([{path:meta.path||"data/lesetexte/topics/"+topicId+".json",content:JSON.stringify(topicData,null,2)},{path:INDEX,content:JSON.stringify(idx,null,2)}]);
      indexData=null;await loadAdminTexts();$("leseAdminText").value=id;loadAdminTextEditor();status.textContent="تم إنشاء النص. أكمل بياناته ثم احفظ التعديلات.";
    }catch(e){status.textContent="تعذر إنشاء النص: "+e.message;}
  }
  async function deleteAdminText(){
    const topicId=$("leseAdminTopic")?.value,id=$("leseAdminText")?.value,status=$("leseAdminStatus");if(!topicId||!id)return;
    if(!confirm("هل تريد حذف هذا النص نهائيًا من Lesetexte؟"))return;
    try{
      const idx=await getIndex(),meta=idx.topics.find(t=>t.id===topicId);
      if(!meta)throw Error("الموضوع غير موجود في الفهرس.");
      const topicPath=meta.path||"data/lesetexte/topics/"+topicId+".json";
      const remaining=topicData.texts.filter(t=>t.id!==id);
      const files=[],deletes=[];
      if(remaining.length){
        topicData.texts=remaining;meta.textCount=remaining.length;
        files.push({path:topicPath,content:JSON.stringify(topicData,null,2)},{path:INDEX,content:JSON.stringify(idx,null,2)});
      }else{
        idx.topics=idx.topics.filter(t=>t.id!==topicId);
        files.push({path:INDEX,content:JSON.stringify(idx,null,2)});
        deletes.push(topicPath);
      }
      await window.SPEKTRUM_GH_SYNC.saveChanges(files,deletes);
      topicData=null;indexData=null;await loadAdminTopics();$("leseAdminText").innerHTML="";$("leseAdminEditor").value="";adminOriginalJson="";$("leseAdminVisual").innerHTML="";status.textContent="تم حذف النص من الفهرس والمحتوى.";
    }catch(e){status.textContent="تعذر الحذف: "+e.message;}
  }
  async function deleteAdminTopic(){
    const topicId=$("leseAdminTopic")?.value,status=$("leseAdminStatus");if(!topicId)return;
    if(!confirm("سيتم حذف الموضوع وكل النصوص التابعة له من الموقع. هل تريد المتابعة؟"))return;
    try{
      const idx=await getIndex(),currentMeta=idx.topics.find(t=>t.id===topicId);
      if(!currentMeta)throw Error("الموضوع غير موجود في الفهرس.");
      const metaPath=currentMeta.path||"data/lesetexte/topics/"+topicId+".json";
      idx.topics=idx.topics.filter(t=>t.id!==topicId);
      await window.SPEKTRUM_GH_SYNC.saveChanges([{path:INDEX,content:JSON.stringify(idx,null,2)}],[metaPath]);
      topicData=null;indexData=null;await loadAdminTopics();$("leseAdminText").innerHTML="";$("leseAdminEditor").value="";adminOriginalJson="";$("leseAdminVisual").innerHTML="";status.textContent="تم حذف الموضوع وكل نصوصه من الفهرس.";
    }catch(e){status.textContent="تعذر الحذف: "+e.message;}
  }
  async function installAdmin(){const select=$("addContentType");if(!select||$("addPane_lesetexte"))return;const pane=document.createElement("div");pane.id="addPane_lesetexte";pane.className="hidden rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3";const b1IndexButton=window.SITE_CONFIG?.ID==="b1v1"?'<button type="button" id="leseB1IndexButton" class="px-3 py-2 rounded-lg border border-indigo-300 text-indigo-700 dark:text-indigo-300 text-xs">B1 Inhaltsverzeichnis</button>':"";pane.innerHTML='<div class="flex items-center justify-between gap-2 flex-wrap"><b>إدارة Lesetexte</b>'+b1IndexButton+'</div><div id="b1InhaltsverzeichnisPanel" class="hidden mt-3"></div><div class="flex flex-wrap gap-2"><button type="button" id="leseAdminNewText" class="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs">+ نص جديد</button></div><b>استيراد JSON تلقائي التصنيف</b><p class="text-xs text-slate-500">ارفع ملف JSON وفق deutsch_lesson_schema_v1. يطابق النظام category.main_de وcategory.sub_de تلقائيًا مع الفهرس الموضوعي الأساسي؛ لا تختار درسًا أو موضوعًا يدويًا.</p><input id="lesetexteUpload" type="file" accept=".json,application/json" class="block text-xs"><textarea id="lesetexteJson" rows="9" dir="ltr" class="w-full p-3 rounded-xl border bg-slate-50 dark:bg-slate-900 font-mono text-xs" placeholder="JSON وفق deutsch_lesson_schema_v1"></textarea><button type="button" id="lesetexteValidate" class="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs">معاينة والتحقق</button><div id="lesetexteStatus" class="text-xs"></div>';pane.insertAdjacentHTML("beforeend","<div class=\"mt-5 pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3\"><b>تحرير النصوص الموجودة (اختياري — لا يؤثر على الاستيراد)</b><div class=\"flex flex-wrap gap-2\"><button type=\"button\" id=\"leseAdminLoad\" class=\"px-3 py-2 rounded-lg bg-slate-700 text-white text-xs\">تحميل الموضوعات</button><select id=\"leseAdminTopic\" class=\"min-w-0 flex-1 p-2 rounded-lg border bg-white dark:bg-slate-900 text-xs\"><option value=\"\">اختر الموضوع الفرعي</option></select><select id=\"leseAdminText\" class=\"min-w-0 flex-1 p-2 rounded-lg border bg-white dark:bg-slate-900 text-xs\"><option value=\"\">اختر النص</option></select></div><textarea id=\"leseAdminEditor\" rows=\"12\" dir=\"ltr\" class=\"w-full p-3 rounded-xl border bg-slate-50 dark:bg-slate-900 font-mono text-xs\" placeholder=\"اختر نصًا لتحرير بياناته الكاملة بصيغة JSON.\"></textarea><div class=\"flex flex-wrap gap-2\"><button type=\"button\" id=\"leseAdminSave\" class=\"px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs\">حفظ تعديل النص</button><button type=\"button\" id=\"leseAdminDeleteText\" class=\"px-3 py-2 rounded-lg bg-red-600 text-white text-xs\">حذف النص</button><button type=\"button\" id=\"leseAdminDeleteTopic\" class=\"px-3 py-2 rounded-lg bg-red-800 text-white text-xs\">حذف الموضوع بالكامل</button></div><div id=\"leseAdminStatus\" class=\"text-xs text-slate-500\" aria-live=\"polite\"></div></div>");const editor=$("leseAdminEditor"),visual=document.createElement("div");visual.id="leseAdminVisual";visual.className="space-y-3";editor?.insertAdjacentElement("beforebegin",visual);if(editor){const details=document.createElement("details");details.className="rounded-xl border border-slate-200 dark:border-slate-700 p-3";const summary=document.createElement("summary");summary.className="cursor-pointer text-xs font-bold";summary.textContent="محرر JSON المتقدم (اختياري)";editor.parentNode.insertBefore(details,editor);details.appendChild(summary);details.appendChild(editor);}const target=$("addLessonModalBackdrop")?.querySelector(".p-6.overflow-y-auto");if(!target)return;target.appendChild(pane);const originalToggle=window.toggleAddContentType;if(typeof originalToggle==="function")window.toggleAddContentType=function(){originalToggle.apply(this,arguments);const active=select.value==="lesetexte";pane.classList.toggle("hidden",!active);if(active){$("addTargetChapterWrap")?.classList.add("hidden");$("addPositionWrap")?.classList.add("hidden");}};const originalSubmit=window.submitAddContent;if(typeof originalSubmit==="function")window.submitAddContent=function(){if(select.value==="lesetexte")return saveImport();return originalSubmit.apply(this,arguments);};$("lesetexteUpload").addEventListener("change",e=>{const f=e.target.files?.[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{$("lesetexteJson").value=String(rd.result||"");validateImport();};rd.readAsText(f);});$("lesetexteValidate").addEventListener("click",validateImport);$("leseAdminNewText").addEventListener("click",createAdminText);$("leseB1IndexButton")?.addEventListener("click",toggleB1Inhaltsverzeichnis);$("leseAdminLoad").addEventListener("click",loadAdminTopics);$("leseAdminTopic").addEventListener("change",loadAdminTexts);$("leseAdminText").addEventListener("change",loadAdminTextEditor);$("leseAdminSave").addEventListener("click",saveAdminText);$("leseAdminDeleteText").addEventListener("click",deleteAdminText);$("leseAdminDeleteTopic").addEventListener("click",deleteAdminTopic);window.toggleAddContentType?.();}
  function validateTextObject(x){
    if(!x||typeof x!=="object"||!x.id||!Array.isArray(x.blocks))throw Error("كل نص يحتاج id وblocks.");
    if(!Array.isArray(x.quiz)||x.quiz.length!==10)throw Error("كل نص يجب أن يحتوي على 10 أسئلة بالضبط.");
    const blockIds=new Set(),allowedBlocks=new Set(["paragraph","vocabulary","vocab","sentence_analysis","adjective_analysis","grammar","redemittel","reading","speaking"]);
    x.blocks.forEach((b,i)=>{
      if(!b||typeof b!=="object")throw Error("أحد أجزاء النص غير صالح.");
      const blockId=b.id||("block-"+i),blockType=b.type||"paragraph";
      if(!allowedBlocks.has(blockType))throw Error("نوع جزء غير مدعوم في الجزء "+(i+1)+": "+blockType);
      if(blockIds.has(blockId))throw Error("معرّف جزء مكرر: "+blockId);blockIds.add(blockId);
      if(blockType==="sentence_analysis"&&(!b.sentenceDe||!b.translationAr||!Array.isArray(b.newExamples)||b.newExamples.length<1||b.newExamples.length>3))throw Error("بيانات تحليل الجملة غير مكتملة في الجزء "+(i+1)+".");
      if((blockType==="vocabulary"||blockType==="vocab")&&!Array.isArray(b.words||b.items))throw Error("قسم المفردات يحتاج قائمة كلمات.");
      if(blockType==="redemittel"&&b.items!==undefined&&!Array.isArray(b.items))throw Error("قائمة Redemittel غير صالحة.");
      if(blockType==="grammar"&&Object.prototype.hasOwnProperty.call(b,"explanationAr")&&!b.explanationAr)throw Error("شرح القاعدة غير موجود في الجزء "+(i+1)+".");
    });
    if(x.level&&(x.level.text!=="B1"||x.level.explanation!=="A1"))throw Error("مستوى النص يجب أن يكون B1 والشرح العربي A1.");
    x.quiz.forEach((q,i)=>{
      if(!q||!(q.questionDe||q.question)||!Array.isArray(q.options))throw Error("بيانات السؤال "+(i+1)+" غير مكتملة.");
      if(q.openQuestion){
        if(!(q.correctAnswer||"").trim())throw Error("الإجابة النموذجية غير موجودة في السؤال "+(i+1)+".");
      }else{
        if(q.options.length<2)throw Error("السؤال "+(i+1)+" يحتاج اختيارين على الأقل.");
        const correct=Number(q.correctIndex??q.correct);
        if(!Number.isInteger(correct)||correct<0||correct>=q.options.length)throw Error("مؤشر الإجابة الصحيحة غير صالح في السؤال "+(i+1)+".");
        if(q.options.some(o=>!(typeof o==="string"||(o&&typeof o==="object"&&(o.de||o.text)))))throw Error("أحد اختيارات السؤال "+(i+1)+" غير صالح.");
      }
      if(!(q.explanationAr||q.explanationDe||q.explain||q.explanation))throw Error("أضف تفسير الإجابة للسؤال "+(i+1)+".");
    });
  }
  function validateLegacyImport(){
    const box=$("lesetexteStatus");
    try{
      const d=JSON.parse($("lesetexteJson").value);
      if(d.type!=="lesetexte-import"||!Array.isArray(d.topics)||!d.topics.length)throw Error("يجب أن يحتوي الملف type=lesetexte-import وtopics.");
      const topicIds=new Set();let count=0;
      d.topics.forEach(t=>{
        if(!t.id||!Array.isArray(t.texts))throw Error("كل موضوع يحتاج id وtexts.");
        if(!/^[a-z0-9][a-z0-9_-]*$/i.test(t.id))throw Error("معرّف الموضوع غير صالح: "+t.id);
        if(topicIds.has(t.id))throw Error("معرّف موضوع مكرر: "+t.id);topicIds.add(t.id);
        const textIds=new Set();
        t.texts.forEach(x=>{
          if(!/^[a-z0-9][a-z0-9_-]*$/i.test(x.id||""))throw Error("معرّف النص غير صالح.");
          if(textIds.has(x.id))throw Error("معرّف نص مكرر داخل الموضوع "+t.id+".");textIds.add(x.id);
          validateTextObject(x);
          if(x.topicId&&x.topicId!==t.id)throw Error("معرّف الموضوع داخل النص لا يطابق الموضوع: "+x.id);
          if(x.lessonData?.quiz&&JSON.stringify(x.lessonData.quiz)!==JSON.stringify(x.quiz))throw Error("اختبار lessonData لا يطابق اختبار الموقع في النص: "+x.id);
          count++;
        });
      });
      box.textContent="الملف سليم: "+d.topics.length+" موضوع / "+count+" نص / "+(count*10)+" سؤال.";
      box.dataset.valid="1";return d;
    }catch(e){box.textContent="خطأ: "+e.message;box.dataset.valid="0";return null;}
  }
  async function saveLegacyImport(){
    const incoming=validateLegacyImport();if(!incoming)return;
    const box=$("lesetexteStatus");
    try{
      const response=await fetch(INDEX,{cache:"no-cache"});
      if(!response.ok)throw Error("تعذر تحميل الفهرس الحالي؛ لم يتم إجراء أي تعديل.");
      const idx=await response.json();
      if(idx.type!=="lesetexte-index"||!Array.isArray(idx.topics))throw Error("الفهرس الحالي غير صالح؛ أوقفنا الاستيراد لحماية البيانات.");
      const files=new Map();
      for(const t of incoming.topics){
        const meta=idx.topics.find(x=>x.id===t.id);
        const path=meta?.path||"data/lesetexte/topics/"+t.id+".json";
        const old=await fetch(path,{cache:"no-cache"});
        let data;
        if(old.ok){
          data=await old.json();
          if(data.topicId!==t.id||!Array.isArray(data.texts))throw Error("ملف الموضوع غير صالح: "+t.id);
        }else if(old.status===404&&!meta){
          data={schemaVersion:1,topicId:t.id,titleDe:t.titleDe||t.id,titleAr:t.titleAr||"",texts:[]};
        }else{
          throw Error("تعذر تحميل ملف الموضوع "+t.id+"؛ لم يتم استبدال أي بيانات.");
        }
        const known=new Set(data.texts.map(x=>x.id));
        for(const x of t.texts){
          if(known.has(x.id))throw Error("النص موجود بالفعل: "+x.id);
          data.texts.push(x);
        }
        data.titleDe=t.titleDe||data.titleDe;
        data.titleAr=t.titleAr||data.titleAr;
        files.set(path,JSON.stringify(data,null,2));
        if(meta){
          meta.titleDe=data.titleDe;meta.titleAr=data.titleAr;meta.textCount=data.texts.length;meta.path=path;
        }else{
          idx.topics.push({id:t.id,titleDe:data.titleDe,titleAr:data.titleAr,textCount:data.texts.length,path});
        }
      }
      files.set(INDEX,JSON.stringify(idx,null,2));
      if(!window.SPEKTRUM_GH_SYNC?.saveFiles)throw Error("آلية الحفظ على GitHub غير جاهزة.");
      await window.SPEKTRUM_GH_SYNC.saveFiles(Array.from(files,([path,content])=>({path,content})));
      indexData=null;topicData=null;
      box.textContent="تم حفظ الملفات على GitHub بنجاح.";
    }catch(e){box.textContent="فشل الحفظ: "+e.message;}
  }
  function normalizeAnswer(value){
    return String(value||"").trim().replace(/\\s+/g," ").toLocaleLowerCase("de");
  }
  function convertSchemaLessonToText(lesson,main,sub,subAr){
    const blocks=[{id:"lesetext",type:"paragraph",title:"Lesetext",de:lesson.text.full_text,ar:lesson.translation||"",sentences:lesson.text.sentences||[]}];
    (lesson.sentence_analysis||[]).forEach((item,i)=>blocks.push({
      id:"sentence-"+(i+1),type:"sentence_analysis",title:"Satz für Satz • الجملة "+(i+1),
      sentenceDe:item.original,translationAr:item.translation_ar,keyItems:item.key_items||[],
      newExamples:(item.new_examples||[]).map(x=>({de:x.de,ar:x.ar,focus:x.focus}))
    }));
    if((lesson.adjective_analysis||[]).length)blocks.push({id:"adjective-analysis",type:"adjective_analysis",title:"Adjektivdeklination • تصريف الصفات",items:lesson.adjective_analysis.map(x=>({
      surfaceForm:x.surface_form,meaningAr:x.meaning_ar,baseForm:x.base_form,noun:x.noun,genus:x.genus,case:x.case,article:x.article,declensionType:x.declension_type,ending:x.ending,reasonAr:x.reason_ar,usage:x.usage
    }))});
    (lesson.grammar||[]).forEach((x,i)=>blocks.push({id:"grammar-"+(i+1),type:"grammar",title:"Grammatik • "+x.name_de,nameDe:x.name_de,explanationAr:x.explanation_ar,structure:x.structure,wordOrderAr:x.word_order_ar,textExample:x.text_example,newExampleDe:x.new_example_de,newExampleAr:x.new_example_ar,commonMistake:x.common_mistake}));
    const vocab=lesson.vocabulary||{};
    if((vocab.items||[]).length||(vocab.word_relations||[]).length)blocks.push({id:"vocabulary",type:"vocabulary",title:"Wortschatz • المفردات",words:(vocab.items||[]).map(x=>({
      word:x.word,wordType:x.word_type,meaningAr:x.meaning_ar,genus:x.genus,article:x.article,plural:x.plural,
      verbForms:x.verb_forms||{},verbProperties:{separable:x.verb_properties?.separable,reflexive:x.verb_properties?.reflexive,caseRequirement:x.verb_properties?.case_requirement,preposition:x.verb_properties?.preposition},
      levelSource:x.level_source||[],usageNote:x.usage_note
    })),wordRelations:(vocab.word_relations||[]).map(x=>({type:x.type,headword:x.headword,entries:(x.entries||[]).map(e=>({word:e.word,meaningAr:e.meaning_ar,distinctionAr:e.distinction_ar,exampleDe:e.example_de,exampleAr:e.example_ar}))}))});
    if((lesson.redemittel||[]).length)blocks.push({id:"redemittel",type:"redemittel",title:"Redemittel • التعبيرات",items:lesson.redemittel.map(x=>({expressionDe:x.expression_de,meaningAr:x.meaning_ar,whenToUseAr:x.when_to_use_ar,exampleDe:x.example_de,exampleAr:x.example_ar}))});
    if(lesson.reading)blocks.push({id:"reading",type:"reading",title:"Lesetraining • فهم القراءة",mainIdea:lesson.reading.main_idea,detailQuestions:lesson.reading.detail_questions||[],contextClues:(lesson.reading.context_clues||[]).map(x=>({word:x.word,contextMeaningAr:x.context_meaning_ar,clue:x.clue}))});
    if(lesson.speaking)blocks.push({id:"speaking",type:"speaking",title:"Sprechen • المحادثة",questions:lesson.speaking.questions||[],instructionDe:lesson.speaking.speaking_task?.instruction_de||"",instructionAr:lesson.speaking.speaking_task?.instruction_ar||"",targetDuration:lesson.speaking.speaking_task?.target_duration||"",requiredPoints:lesson.speaking.speaking_task?.required_points||[],supportPhrases:lesson.speaking.support_phrases||[]});
    const quiz=(lesson.quiz||[]).map((q,i)=>{
      const options=Array.isArray(q.options)?q.options:[],answer=String(q.correct_answer||"").trim();
      let correctIndex=options.findIndex(o=>normalizeAnswer(o)===normalizeAnswer(answer));
      if(correctIndex<0&&options.length){
        if(/^[A-Z]$/i.test(answer))correctIndex=answer.toUpperCase().charCodeAt(0)-65;
        else if(/^\d+$/.test(answer))correctIndex=Number(answer)-1;
      }
      const openQuestion=options.length===0;
      return {questionDe:q.question,options,correctIndex,correctAnswer:answer,openQuestion,explanationAr:q.explanation_ar,sourceType:q.type,number:q.number||i+1};
    });
    return {id:lesson.id,titleDe:lesson.title.de,titleAr:lesson.title.ar,category:{main_de:main.titleDe,main_ar:main.titleAr,sub_de:sub.titleDe,sub_ar:subAr},level:lesson.level,source:lesson.source,sentences:lesson.text.sentences||[],blocks,quiz};
  }
  async function validateSchemaLesson(d){
    if(!d||typeof d!=="object"||d.schema_version!=="1.0.0")throw Error("ملف JSON ليس وفق deutsch_lesson_schema_v1.");
    if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.id||""))throw Error("معرّف النص غير صالح.");
    if(!d.title?.de||!d.title?.ar)throw Error("العنوان الألماني والعربي مطلوبان.");
    if(!d.category?.main_de||!d.category?.main_ar||!d.category?.sub_de||!d.category?.sub_ar)throw Error("بيانات التصنيف الأربعة مطلوبة في category.");
    if(d.level?.text!=="B1"||d.level?.explanation!=="A1")throw Error("المستوى المطلوب هو B1 للنص وA1 للشرح العربي.");
    if(d.source?.file!=="deutsch_redemittel_themenkatalog.md"||!Array.isArray(d.source.source_items))throw Error("بيانات المصدر غير مطابقة للـPrompt المعتمد.");
    if(!Array.isArray(d.adjective_analysis)||!Array.isArray(d.grammar)||!d.vocabulary||!Array.isArray(d.vocabulary.items)||!Array.isArray(d.vocabulary.word_relations)||!Array.isArray(d.redemittel)||!d.reading||typeof d.reading.main_idea!=="string"||!Array.isArray(d.reading.detail_questions)||!Array.isArray(d.reading.context_clues)||!d.speaking||!Array.isArray(d.speaking.questions)||!d.speaking.speaking_task||!Array.isArray(d.speaking.support_phrases))throw Error("بنية JSON لا تطابق الحقول المطلوبة في Schema.");
    if(!d.text?.full_text||!Array.isArray(d.text.sentences)||d.text.sentences.length<5||d.text.sentences.length>6)throw Error("النص يجب أن يحتوي على 5 إلى 6 جمل.");
    if(!d.translation)throw Error("الترجمة العربية الكاملة مطلوبة.");
    if(!Array.isArray(d.sentence_analysis)||d.sentence_analysis.length!==d.text.sentences.length)throw Error("عدد تحليلات الجمل يجب أن يطابق عدد جمل النص.");
    if(!Array.isArray(d.quiz)||d.quiz.length!==10)throw Error("الاختبار يجب أن يحتوي على 10 أسئلة بالضبط.");
    const catalog=await getCatalog(),resolved=resolveThemenkatalogCategory(catalog,d.category);
    const text=convertSchemaLessonToText(d,resolved.main,resolved.sub,d.category.sub_ar);
    validateTextObject(text);
    return {kind:"schema",lesson:d,main:resolved.main,sub:resolved.sub,text,subAr:d.category.sub_ar};
  }
  async function validateImport(){
    const box=$("lesetexteStatus");
    try{
      const raw=JSON.parse($("lesetexteJson").value);
      if(raw?.type==="lesetexte-import"){
        const legacy=validateLegacyImport();if(!legacy)return null;
        box.dataset.kind="legacy";return {kind:"legacy",data:legacy};
      }
      const incoming=await validateSchemaLesson(raw);
      box.textContent="الملف سليم: "+incoming.lesson.title.de+" — "+incoming.main.titleDe+" ← "+incoming.sub.titleDe+" · 10 أسئلة.";
      box.dataset.valid="1";box.dataset.kind="schema";return incoming;
    }catch(e){box.textContent="خطأ: "+e.message;box.dataset.valid="0";box.dataset.kind="";return null;}
  }
  async function saveSchemaImport(incoming){
    const box=$("lesetexteStatus");
    try{
      const response=await fetch(INDEX,{cache:"no-cache"});
      if(!response.ok)throw Error("تعذر تحميل فهرس النصوص الحالي؛ لم يتم إجراء أي تعديل.");
      const idx=await response.json();
      if(idx.type!=="lesetexte-index"||!Array.isArray(idx.topics))throw Error("فهرس النصوص الحالي غير صالح.");
      const catalog=await getCatalog(),main=catalog.mainTopics.find(x=>x.id===incoming.main.id),sub=main?.subtopics.find(x=>x.id===incoming.sub.id);
      if(!main||!sub)throw Error("التصنيف لم يعد موجودًا في الفهرس الأساسي.");
      const meta=idx.topics.find(x=>x.id===sub.id),path=meta?.path||("data/lesetexte/topics/"+sub.id+".json");
      const old=await fetch(path,{cache:"no-cache"});
      let data;
      if(old.ok){data=await old.json();if(data.topicId!==sub.id||!Array.isArray(data.texts))throw Error("ملف الموضوع الفرعي غير صالح: "+sub.titleDe);}
      else if(old.status===404&&!meta)data={schemaVersion:1,topicId:sub.id,titleDe:sub.titleDe,titleAr:sub.titleAr||incoming.subAr,mainTopic:{id:main.id,titleDe:main.titleDe,titleAr:main.titleAr},subtopic:{id:sub.id,titleDe:sub.titleDe,titleAr:sub.titleAr||incoming.subAr},texts:[]};
      else throw Error("تعذر تحميل ملف الموضوع الفرعي؛ لم يتم استبدال أي بيانات.");
      if(data.texts.some(x=>x.id===incoming.text.id))throw Error("هذا النص موجود بالفعل داخل الموضوع الفرعي: "+incoming.text.id);
      data.texts.push(incoming.text);
      data.titleDe=sub.titleDe;data.titleAr=sub.titleAr||incoming.subAr;
      data.mainTopic={id:main.id,titleDe:main.titleDe,titleAr:main.titleAr};
      data.subtopic={id:sub.id,titleDe:sub.titleDe,titleAr:sub.titleAr||incoming.subAr};
      const indexMeta={id:sub.id,titleDe:sub.titleDe,titleAr:sub.titleAr||incoming.subAr,mainId:main.id,mainDe:main.titleDe,mainAr:main.titleAr,subDe:sub.titleDe,subAr:sub.titleAr||incoming.subAr,textCount:data.texts.length,path};
      if(meta)Object.assign(meta,indexMeta);else idx.topics.push(indexMeta);
      const files=[{path,content:JSON.stringify(data,null,2)},{path:INDEX,content:JSON.stringify(idx,null,2)}];
      if(!sub.titleAr&&incoming.subAr){sub.titleAr=incoming.subAr;files.push({path:THEMENKATALOG,content:JSON.stringify(catalog,null,2)});}
      if(!window.SPEKTRUM_GH_SYNC?.saveFiles)throw Error("آلية الحفظ على GitHub غير جاهزة.");
      await window.SPEKTRUM_GH_SYNC.saveFiles(files);
      indexData=null;topicData=null;catalogData=null;
      await loadAdminTopics();
      $("leseAdminTopic").value=sub.id;await loadAdminTexts();
      $("leseAdminText").value=incoming.text.id;loadAdminTextEditor();
      box.textContent="تم استيراد النص بنجاح تحت "+main.titleDe+" ← "+sub.titleDe+".";
    }catch(e){box.textContent="فشل الاستيراد: "+e.message;}
  }
  async function saveImport(){
    const incoming=await validateImport();if(!incoming)return;
    if(incoming.kind==="legacy")return saveLegacyImport();
    return saveSchemaImport(incoming);
  }
  function adminTopicLabel(t){
    const main=t.mainDe||t.mainTopic?.titleDe||"";
    const sub=t.subDe||t.titleDe||t.id;
    return main?main+" → "+sub:sub;
  }
  async function toggleB1Inhaltsverzeichnis(){
    const panel=$("b1InhaltsverzeichnisPanel");if(!panel)return;
    if(!panel.classList.contains("hidden")){panel.classList.add("hidden");return;}
    panel.classList.remove("hidden");panel.innerHTML='<p class="text-sm text-slate-500 p-3">جاري تحميل فهرس الكتاب...</p>';
    try{
      if(!b1IndexData){
        const r=await fetch(B1_BOOK_INDEX,{cache:"no-cache"});
        if(!r.ok)throw Error("تعذر تحميل ملف فهرس B1 Inhaltsverzeichnis.");
        const d=await r.json();
        if(d.type!=="spektrum-b1-inhaltsverzeichnis"||!Array.isArray(d.chapters)||d.chapters.length!==12)throw Error("ملف فهرس B1 غير صالح.");
        b1IndexData=d;
      }
      const chapters=b1IndexData.chapters.map(ch=>{
        const sections=ch.sections.map(sec=>{
          const items=sec.items.map(item=>'<li class="'+(item.depth?'ml-5 text-slate-600 dark:text-slate-400':'')+' py-0.5">'+esc(item.text)+'</li>').join("");
          return '<details class="rounded-lg border border-slate-200 dark:border-slate-700 p-3"><summary class="cursor-pointer text-sm font-bold">'+esc(sec.title)+' <span class="text-xs text-slate-500">('+sec.items.length+')</span></summary><ul class="list-disc list-inside text-xs sm:text-sm mt-2 space-y-1">'+items+'</ul></details>';
        }).join("");
        return '<details class="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"><summary class="cursor-pointer font-extrabold de-text" dir="ltr">Kapitel '+ch.number+': '+esc(ch.title)+' <span class="text-xs text-slate-500">('+ch.sections.length+' Themen)</span></summary><div class="grid gap-2 mt-3">'+sections+'</div></details>';
      }).join("");
      panel.innerHTML='<div class="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 space-y-3"><div class="flex items-center justify-between gap-2"><b>Spektrum Deutsch B1+ — Kapitel 1–12</b><button type="button" onclick="LESETEXTE.toggleB1Inhaltsverzeichnis()" class="px-3 py-1.5 rounded-lg border text-xs">إغلاق</button></div><p class="text-xs text-slate-500">فهرس الكتاب للعرض والمراجعة فقط؛ لا يُستخدم لتصنيف ملفات JSON.</p><div class="grid gap-2 max-h-[65vh] overflow-y-auto pr-1">'+chapters+'</div></div>';
    }catch(e){panel.innerHTML='<p class="p-3 rounded-xl bg-red-50 text-red-700 text-sm">'+esc(e.message)+'</p>';}
  }
  window.LESETEXTE={render,openTopic,openText,renderText,toggleOne,toggleAll,setSidebarControl,complete,saveText,saveSentence,startQuiz,answer,revealOpenAnswer,markOpenAnswer,next,print:printCurrent,printTopic,renderProgressSummary,adminAddBlock,adminRemoveBlock,adminAddWord,adminRemoveWord,toggleB1Inhaltsverzeichnis};window.renderLesetexteView=render;
  function onReady(){installAdmin();setTimeout(()=>{const btn=$("modeLesetexteBtn");if(btn?.classList.contains("bg-white")){setSidebarControl(true);render();}},0);}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",onReady);else onReady();
})();