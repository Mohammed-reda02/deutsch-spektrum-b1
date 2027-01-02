(() => {
  "use strict";
  const INDEX="data/lesetexte/index.json", CATALOG="data/lesetexte/themenkatalog.json", B1_INDEX="data/lesetexte/b1-inhaltsverzeichnis.json", $=id=>document.getElementById(id);
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  let indexData=null,catalogData=null,b1IndexData=null,topicData=null,currentText=null,quizSession=null,showAll=true;
  const state=()=>{const raw=window.PROGRESS_APP?.load?.()?.lesetexteState||{},attempts=raw.attempts&&typeof raw.attempts==="object"&&!Array.isArray(raw.attempts)?raw.attempts:{};return{...raw,completed:Array.isArray(raw.completed)?raw.completed.filter(x=>typeof x==="string"):[],bookmarks:Array.isArray(raw.bookmarks)?raw.bookmarks.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[],sentenceBookmarks:Array.isArray(raw.sentenceBookmarks)?raw.sentenceBookmarks.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[],attempts:Object.fromEntries(Object.entries(attempts).map(([key,value])=>[key,Array.isArray(value)?value.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[]]))};};
  function saveState(next){if(window.PROGRESS_APP?.saveLesetexteState)window.PROGRESS_APP.saveLesetexteState(next);else localStorage.setItem((window.SITE_CONFIG?.ID||"site")+"_LESETEXTE",JSON.stringify(next));}
  async function getLearningJson(path,force=false){
    const offline=window.SPEKTRUM_OFFLINE_CONTENT;
    if(!force&&offline?.get){
      const cached=await offline.get(path);
      if(cached!==null&&cached!==undefined)return cached;
    }
    try{
      const response=await fetch(path+(force?"?t="+Date.now():""),{cache:"no-cache"});
      if(!response.ok)throw Error("HTTP "+response.status);
      return await response.json();
    }catch(error){
      const cached=await offline?.get?.(path);
      if(cached!==null&&cached!==undefined)return cached;
      throw error;
    }
  }
  async function getIndex(force=false){
    if(indexData&&!force)return indexData;
    const d=await getLearningJson(INDEX,force);
    if(d.type!=="lesetexte-index"||!Array.isArray(d.topics))throw Error("صيغة فهرس Lesetexte غير صحيحة.");
    indexData=d;return d;
  }
  async function getTopic(meta){
    if(topicData?.topicId===meta.id)return topicData;
    const path=meta.path||("data/lesetexte/topics/"+meta.id+".json");
    const d=await getLearningJson(path,false);
    if(d.topicId!==meta.id)throw Error("ملف الموضوع غير صالح.");
    // Independent lesson files are prefetched and stored by the shared offline-content manager.
    if(Array.isArray(d.textFiles)){
      const texts=await Promise.all(d.textFiles.map(async entry=>{
        if(!entry||typeof entry.id!=="string"||typeof entry.path!=="string"||!entry.path.startsWith("data/lesetexte/texts/")||!entry.path.endsWith(".json"))throw Error("قائمة ملفات النصوص غير صالحة.");
        const text=await getLearningJson(entry.path,false);
        if(text.id!==entry.id)throw Error("معرّف النص لا يطابق اسم الملف: "+entry.id);
        return text;
      }));
      topicData={...d,texts};
    }else if(Array.isArray(d.texts)){
      topicData=d;
    }else{
      throw Error("ملف الموضوع لا يحتوي على قائمة نصوص صالحة.");
    }
    return topicData;
  }
  async function getCatalog(force=false){
    if(catalogData&&!force)return catalogData;
    const d=await getLearningJson(CATALOG,force);
    if(d.type!=="lesetexte-themenkatalog"||!Array.isArray(d.mainTopics))throw Error("صيغة الفهرس العام غير صحيحة.");
    catalogData=d;return d;
  }
  async function getB1Index(force=false){
    if(b1IndexData&&!force)return b1IndexData;
    const d=await getLearningJson(B1_INDEX,force);
    if(d.type!=="spektrum-b1-book-index"||!Array.isArray(d.chapters)||d.chapters.length!==12)throw Error("ملف فهرس B1 غير صالح.");
    b1IndexData=d;return d;
  }
  function ensureLesetexteStyles(){
    if(document.getElementById("lesetexte-visual-system"))return;
    const style=document.createElement("style");style.id="lesetexte-visual-system";
    style.textContent=`
      #contentViewport .lesetexte-root .lese-block{position:relative;overflow:hidden;border-width:1px 1px 1px 4px!important;box-shadow:0 2px 8px rgba(20,20,20,.035)}
      #contentViewport .lesetexte-root .lese-block>h3{padding-bottom:.65rem;border-bottom:1px solid var(--lese-accent-border);color:var(--lese-accent-text)}
      #contentViewport .lesetexte-root .lese-block--text{--lese-accent:#0f766e;--lese-accent-text:#115e59;--lese-accent-border:#99d5cb;background:#f0faf8!important;border-color:#b7e4dc!important}
      #contentViewport .lesetexte-root .lese-block--sentence{--lese-accent:#2563eb;--lese-accent-text:#1e40af;--lese-accent-border:#b6d0fb;background:#f2f7ff!important;border-color:#bfd5fb!important}
      #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-1{--lese-accent:#2563eb;--lese-accent-text:#1e40af;--lese-accent-border:#b6d0fb;background:#f2f7ff!important;border-color:#bfd5fb!important}
      #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-2{--lese-accent:#7c3aed;--lese-accent-text:#6d28d9;--lese-accent-border:#d8c4fb;background:#f8f4ff!important;border-color:#ddccfa!important}
      #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-3{--lese-accent:#0f766e;--lese-accent-text:#115e59;--lese-accent-border:#a8ddd4;background:#f0faf8!important;border-color:#b5e2da!important}
      #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-4{--lese-accent:#c2410c;--lese-accent-text:#9a3412;--lese-accent-border:#f3c5a7;background:#fff7f1!important;border-color:#f3c5a7!important}
      #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-5{--lese-accent:#be185d;--lese-accent-text:#9d174d;--lese-accent-border:#f0bad1;background:#fff4f8!important;border-color:#efc2d4!important}
      #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-6{--lese-accent:#15803d;--lese-accent-text:#166534;--lese-accent-border:#b7dfc4;background:#f2faf4!important;border-color:#b9dfc4!important}
      #contentViewport .lesetexte-root .lese-block--vocab{--lese-accent:#15803d;--lese-accent-text:#166534;--lese-accent-border:#b7dfc4;background:#f2faf4!important;border-color:#b9dfc4!important}
      #contentViewport .lesetexte-root .lese-block--adjective{--lese-accent:#b45309;--lese-accent-text:#92400e;--lese-accent-border:#f2d29b;background:#fff9ed!important;border-color:#f2d7aa!important}
      #contentViewport .lesetexte-root .lese-block--grammar{--lese-accent:#0f766e;--lese-accent-text:#115e59;--lese-accent-border:#9bd5cb;background:#f2faf8!important;border-color:#a8d8cf!important}
      #contentViewport .lesetexte-root .lese-block--redemittel{--lese-accent:#c2410c;--lese-accent-text:#9a3412;--lese-accent-border:#f3c5a7;background:#fff7f1!important;border-color:#f3c5a7!important}
      #contentViewport .lesetexte-root .lese-block--reading{--lese-accent:#0369a1;--lese-accent-text:#075985;--lese-accent-border:#a9d9ee;background:#f1faff!important;border-color:#b4dfef!important}
      #contentViewport .lesetexte-root .lese-block--speaking{--lese-accent:#be185d;--lese-accent-text:#9d174d;--lese-accent-border:#f0bad1;background:#fff4f8!important;border-color:#efc2d4!important}
      #contentViewport .lesetexte-root .lese-block .lese-accent-panel{background:color-mix(in srgb,var(--lese-accent) 7%,white);border:1px solid var(--lese-accent-border);border-radius:.8rem;padding:.8rem}
      #contentViewport .lesetexte-root .lese-block .de-text{color:#171717}
      #contentViewport .lesetexte-root .lese-block .ar-text{color:#55515a}
      #contentViewport .lesetexte-root .lese-block .lese-block-tag{display:inline-flex;align-items:center;gap:.35rem;padding:.2rem .55rem;border-radius:.5rem;background:color-mix(in srgb,var(--lese-accent) 11%,white);color:var(--lese-accent-text);font-size:.7rem;font-weight:800}
      .dark #contentViewport .lesetexte-root .lese-block--text{background:#203b39!important;border-color:#3b7770!important;--lese-accent-text:#9ee6dc;--lese-accent-border:#416d68}
      .dark #contentViewport .lesetexte-root .lese-block--sentence{background:#202f49!important;border-color:#42699f!important;--lese-accent-text:#b8d2ff;--lese-accent-border:#45638e}
      .dark #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-1{background:#202f49!important;border-color:#42699f!important;--lese-accent-text:#b8d2ff;--lese-accent-border:#45638e}
      .dark #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-2{background:#34284b!important;border-color:#7657a5!important;--lese-accent-text:#dec9ff;--lese-accent-border:#7657a5}
      .dark #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-3{background:#203b39!important;border-color:#3b7770!important;--lese-accent-text:#9ee6dc;--lese-accent-border:#416d68}
      .dark #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-4{background:#462d25!important;border-color:#8e5943!important;--lese-accent-text:#ffc09e;--lese-accent-border:#8e5943}
      .dark #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-5{background:#422b38!important;border-color:#8c4b69!important;--lese-accent-text:#f4b8d1;--lese-accent-border:#8c4b69}
      .dark #contentViewport .lesetexte-root .lese-block--sentence.lese-sentence-tone-6{background:#20392b!important;border-color:#427454!important;--lese-accent-text:#a8e5ba;--lese-accent-border:#477857}
      .dark #contentViewport .lesetexte-root .lese-block--vocab{background:#20392b!important;border-color:#427454!important;--lese-accent-text:#a8e5ba;--lese-accent-border:#477857}
      .dark #contentViewport .lesetexte-root .lese-block--adjective{background:#45351f!important;border-color:#88632f!important;--lese-accent-text:#f6d59d;--lese-accent-border:#8d6b3e}
      .dark #contentViewport .lesetexte-root .lese-block--grammar{background:#203b39!important;border-color:#3b7770!important;--lese-accent-text:#9ee6dc;--lese-accent-border:#416d68}
      .dark #contentViewport .lesetexte-root .lese-block--redemittel{background:#462d25!important;border-color:#8e5943!important;--lese-accent-text:#ffc09e;--lese-accent-border:#8e5943}
      .dark #contentViewport .lesetexte-root .lese-block--reading{background:#203544!important;border-color:#47778d!important;--lese-accent-text:#a9e2f7;--lese-accent-border:#47778d}
      .dark #contentViewport .lesetexte-root .lese-block--speaking{background:#422b38!important;border-color:#8c4b69!important;--lese-accent-text:#f4b8d1;--lese-accent-border:#8c4b69}
      .dark #contentViewport .lesetexte-root .lese-block .de-text{color:#f7f3ef}
      .dark #contentViewport .lesetexte-root .lese-block .ar-text{color:#ded6d1}
      #contentViewport .lesetexte-root .lese-quiz-question{background:var(--sp-reading-white,#fff);border:1px solid #e6ddd2;border-radius:1rem;padding:1rem}
      #contentViewport .lesetexte-root .lese-quiz-option{display:flex;width:100%;align-items:flex-start;gap:.7rem;text-align:right;padding:.8rem;border:1px solid #d8dce3;border-radius:.8rem;background:#fff;color:#222;transition:border-color .15s,background .15s}
      #contentViewport .lesetexte-root .lese-quiz-option.is-selected{border-color:#0f766e;background:#d3efe9;box-shadow:inset 0 0 0 2px #0f766e;font-weight:800}
      #contentViewport .lesetexte-root .lese-quiz-option.is-selected>span:first-child{background:#0f766e;border-color:#0f766e;color:#fff}
      #contentViewport .lesetexte-root .lese-quiz-option:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}
      #contentViewport .lesetexte-root .lese-quiz-result-correct{background:#edf8f0;border:1px solid #b7dfc4;border-right:4px solid #16803d}
      #contentViewport .lesetexte-root .lese-quiz-result-wrong{background:#fff1f1;border:1px solid #f1c1c1;border-right:4px solid #dc2626}
      .dark #contentViewport .lesetexte-root .lese-quiz-question{background:#302528;border-color:#514044}
      .dark #contentViewport .lesetexte-root .lese-quiz-option{background:#292326;color:#f4f0ed;border-color:#5a4549}
      .dark #contentViewport .lesetexte-root .lese-quiz-option.is-selected{background:#23423e;border-color:#70c9bc}
      .dark #contentViewport .lesetexte-root .lese-quiz-result-correct{background:#20392b;border-color:#477857;color:#e7f8ec}
      .dark #contentViewport .lesetexte-root .lese-quiz-result-wrong{background:#442a2d;border-color:#8e4d55;color:#ffe7e7}
      #contentViewport .lesetexte-root .lese-quiz-option:disabled{cursor:default;opacity:1}
      /* Book Maker reader look: white cards, one colour per section in turn */
      #contentViewport .lesetexte-root .lese-block.lese-block{--c:#2f6fd6;background:#fff!important;border:1.5px solid color-mix(in srgb,var(--c) 35%,#fff)!important;border-top:4px solid var(--c)!important;border-radius:14px;box-shadow:0 4px 12px -10px var(--c);text-align:start}
      #contentViewport .lesetexte-root .lese-block:nth-child(6n+2){--c:#1f8a5f}
      #contentViewport .lesetexte-root .lese-block:nth-child(6n+3){--c:#c2621d}
      #contentViewport .lesetexte-root .lese-block:nth-child(6n+4){--c:#7b4fc4}
      #contentViewport .lesetexte-root .lese-block:nth-child(6n+5){--c:#c23b63}
      #contentViewport .lesetexte-root .lese-block:nth-child(6n){--c:#0d8591}
      #contentViewport .lesetexte-root .lese-block>h3{color:var(--c);border-bottom:1px solid color-mix(in srgb,var(--c) 18%,#fff)}
      #contentViewport .lesetexte-root .lese-block h4{color:var(--c);border-inline-start:3px solid var(--c);padding-inline-start:8px;font-weight:800;font-size:1.05rem;margin:.9rem 0 .4rem}
      #contentViewport .lesetexte-root .lese-block ul{list-style:disc;padding:.4rem 1.4rem;border:1px solid color-mix(in srgb,var(--c) 18%,#fff);border-radius:10px;margin:.3rem 0}
      #contentViewport .lesetexte-root .lese-block li{list-style-position:outside;margin-block:4px}
      #contentViewport .lesetexte-root .lese-block li::marker{color:var(--c);font-size:1.2em}
      #contentViewport .lesetexte-root .lese-block [dir=rtl]{direction:rtl;text-align:right}
      #contentViewport .lesetexte-root .lese-block [dir=ltr]{direction:ltr;text-align:left}
      #contentViewport .lesetexte-root .lese-block table{border-collapse:collapse;width:100%}
      #contentViewport .lesetexte-root .lese-block td{border:1px solid color-mix(in srgb,var(--c) 30%,#fff);padding:4px 6px;vertical-align:top}
      #contentViewport .lesetexte-root .lese-block tr:first-child td{background:color-mix(in srgb,var(--c) 10%,#fff);color:var(--c);font-weight:800}
      #contentViewport .lesetexte-root .lese-note{background:color-mix(in srgb,var(--c) 9%,#fff);border-inline-start:4px solid var(--c);border-radius:10px;padding:.6rem .8rem;margin:.4rem 0}
      #contentViewport .lesetexte-root .lese-hl{font-style:normal;font-weight:800;color:inherit;background:var(--hl);padding:0 .1em;-webkit-box-decoration-break:clone;box-decoration-break:clone}
      .hl-0{--hl:#ffe69a}.hl-1{--hl:#bfe8cf}.hl-2{--hl:#ffc9d2}.hl-3{--hl:#c9dcff}.hl-4{--hl:#dfcffb}.hl-5{--hl:#ffdab5}
      .dark #contentViewport .lesetexte-root .lese-block{background:#292f32!important}
      .dark #contentViewport .lesetexte-root .lese-block tr:first-child td,.dark #contentViewport .lesetexte-root .lese-note{background:#343b3f}
      .dark .hl-0{--hl:#66521d}.dark .hl-1{--hl:#24563b}.dark .hl-2{--hl:#67313b}.dark .hl-3{--hl:#29466f}.dark .hl-4{--hl:#49356c}.dark .hl-5{--hl:#704222}
    `;
    // The print copy lives outside #contentViewport and must look the same.
    style.textContent=style.textContent.replaceAll("#contentViewport",":is(#contentViewport,.lese-print)");
    document.head.appendChild(style);
  }
  function shell(html){ensureLesetexteStyles();const el=$("contentViewport");if(el)el.innerHTML='<section class="space-y-4 lesetexte-root">'+html+'</section>';}
  function heading(title,back="",extra=""){return '<div class="flex items-center justify-between gap-3 flex-wrap"><div class="flex items-center gap-2 min-w-0"><h1 class="text-2xl font-extrabold de-text min-w-0">'+esc(title)+'</h1>'+extra+'</div>'+(back?'<button onclick="'+back+'" class="px-3 py-2 rounded-xl border text-sm">رجوع</button>':"")+'</div>';}

  const normTitle=value=>String(value||"").toLocaleLowerCase().replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").replace(/ß/g,"ss").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g," ").trim();
  const BOOK_ITEM_ALIASES={
    "sich kennenlernen":"Fragen und Antworten zur Person",
    "sich und andere vorstellen":"Fragen und Antworten zur Person",
    "alltagsaktivitaeten":"Tagesablauf, alltägliche Aktivitäten",
    "freizeit und freizeitverhalten":"Freizeitaktivitäten",
    "ueber freizeitaktivitaeten sprechen":"Freizeitaktivitäten",
    "biografisches":"Eine Biografie",
    "eine kurzbiografie verstehen":"Eine Biografie",
    "berufe und berufliche taetigkeiten":"Berufe und Tätigkeiten",
    "berufe und berufliche tatigkeiten":"Berufe und Tätigkeiten",
    "ueber berufe sprechen":"Berufe und Tätigkeiten",
    "nahrungsmittel und lieblingsgerichte":"Nahrungsmittel, Lieblingsgerichte, Kochen",
    "kochen und rezepte":"Nahrungsmittel, Lieblingsgerichte, Kochen",
    "ein kochrezept lesen und ueber das kochen sprechen":"Nahrungsmittel, Lieblingsgerichte, Kochen",
    "ueber lieblingsspeisen und ernaehrungsgewohnheiten berichten":"Über Essgewohnheiten berichten",
    "ueber das lernen sprechen":"Lernen",
    "ueber verschiedene formen des lernens sprechen":"Wie wir lernen",
    "staedte":"Informationen über eine Stadt",
    "ueber staedte sprechen und eine stadt praesentieren":"Informationen über eine Stadt",
    "staedte und umwelt":"Grüne Städte",
    "gesundheitliche probleme":"Der Körper und gesundheitliche Probleme",
    "medizinische hausmittel":"Hausmittel",
    "der deutsche durchschnittsbuerger":"Wie wir leben",
    "gewohnheiten im alltag":"Tagesablauf, alltägliche Aktivitäten",
    "reisen frueher und heute":"Reisen",
    "umwelt und verkehrsmittel":"Umwelt und Verkehr",
    "berufe im bereich audiovisuelle medien":"Audiovisuelle Medien",
    "einfuehrung des frauenwahlrechts":"Frauenwahlrecht",
    "sehenswuerdigkeiten in berlin":"Informationen über Berliner Sehenswürdigkeiten",
    "forschung und forschungsfoerderung":"Geld für die Forschung",
    "erfinderinnen":"Erfinder und Erfindungen",
    "wichtige faktoren im berufsleben":"Wichtig im Job",
    "lernformen":"Wie wir lernen",
    "gesund und fit":"Fit und gesund",
    "mittagsruhe":"Power-Nap",
    "koerperteile":"Der Körper",
    "nationalitaeten":"Länder und Sprachen (Auswahl)",
    "eigentum":"Besitz/Eigentum",
    "lotto und geld":"Im Lotto gewinnen",
    "eigenschaften von politikern":"Politik und Politiker",
    "bewerbungsschreiben":"Bewerbung um ein Praktikum"
  };
  function findBookTopic(item,catalog){
    const wanted=BOOK_ITEM_ALIASES[normTitle(item)]||item,key=normTitle(wanted);
    for(const main of catalog.mainTopics||[]){
      const sub=(main.subtopics||[]).find(x=>normTitle(x.titleDe)===key);
      if(sub)return {main,sub};
    }
    return null;
  }
  function topicMetaForSubtopic(main,sub,index){
    return (index.topics||[]).find(t=>String(t.subtopicId||"")===String(sub.id)&&String(t.mainTopicId||"")===String(main.id))
      ||(index.topics||[]).find(t=>normTitle(t.subtopicTitleDe||t.titleDe)===normTitle(sub.titleDe));
  }
  function isTopicAvailable(meta){return !!meta&&Number(meta.textCount)>0;}
  function indexActionButton(label,action){
    return '<button type="button" onclick="LESETEXTE.'+action+'()" class="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-extrabold">'+esc(label)+'</button>';
  }
  function indexHeading(title,buttonLabel,action){
    return '<div class="flex flex-wrap items-center justify-between gap-3"><h1 class="text-2xl font-extrabold de-text">'+esc(title)+'</h1>'+indexActionButton(buttonLabel,action)+'</div>';
  }
  async function renderGeneralIndex(){
    at("all");
    shell('<p class="p-8 text-center">جاري تحميل الفهرس...</p>');
    try{
      const [catalog,index]=await Promise.all([getCatalog(),getIndex()]);
      const groups=(catalog.mainTopics||[]).map(main=>{
        const entries=(main.subtopics||[]).map(sub=>{
          const meta=topicMetaForSubtopic(main,sub,index),active=isTopicAvailable(meta);
          const label='<span class="font-semibold" dir="ltr">'+esc(sub.titleDe)+'</span>'+(sub.titleAr?'<span class="block text-xs mt-1" dir="rtl">'+esc(sub.titleAr)+'</span>':'');
          return active
            ? '<button type="button" onclick="LESETEXTE.openAvailableTopic(&#39;'+esc(meta.id)+'&#39;)" class="w-full text-left flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-400 hover:bg-amber-50/60 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100"><span>'+label+'</span><span class="text-xs font-bold text-emerald-600 dark:text-emerald-400 shrink-0">متاح · '+Number(meta.textCount)+'</span></button>'
            : '<div aria-disabled="true" class="w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed"><span>'+label+'</span><span class="text-xs shrink-0">قريبًا</span></div>';
        }).join("");
        const available=(main.subtopics||[]).filter(sub=>isTopicAvailable(topicMetaForSubtopic(main,sub,index))).length;
        return '<details class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 overflow-hidden"><summary class="cursor-pointer list-none flex items-center justify-between gap-3 p-4 hover:bg-slate-100 dark:hover:bg-slate-800"><span><span class="block font-extrabold text-slate-800 dark:text-slate-100" dir="ltr">'+esc(main.titleDe)+'</span><span class="block text-xs text-slate-500 dark:text-slate-400 mt-1" dir="rtl">'+esc(main.titleAr||"")+'</span></span><span class="text-xs font-bold text-slate-500 shrink-0">'+available+'/'+(main.subtopics||[]).length+'</span></summary><div class="p-3 pt-0 grid gap-2">'+entries+'</div></details>';
      }).join("");
      shell(indexHeading("Lesetexte","B1 Inhaltsverzeichnis","openBookIndex")+'<section class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 space-y-2"><p class="text-sm text-slate-600 dark:text-slate-300">اختار الموضوع الرئيسي، وبعدها اضغط على موضوع فرعي متاح لفتح النص مباشرة.</p><div class="flex flex-wrap gap-3 text-xs"><span class="text-emerald-600 dark:text-emerald-400">● متاح: يوجد نص</span><span class="text-slate-400">● رمادي: لم يُضف نص بعد</span></div></section><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">'+groups+'</div>');
    }catch(e){shell(indexHeading("Lesetexte","B1 Inhaltsverzeichnis","openBookIndex")+'<p class="p-5 rounded-xl bg-red-50 text-red-700">'+esc(e.message)+'</p>');}
  }
  function renderBookIndexResults(query=""){
    const host=$("lesetexteBookIndexResults");
    if(!host||!b1IndexData)return;
    const q=normTitle(query);
    const chapters=b1IndexData.chapters.map(chapter=>{
      const chapterMatch=!q||normTitle(chapter.title).includes(q);
      const topics=chapter.sections.filter(section=>section.title==="Themen und Wortschatz").flatMap(section=>section.items);
      const items=topics.filter(item=>chapterMatch||normTitle(item).includes(q)).map(item=>{
        const match=findBookTopic(item,catalogData),meta=match?topicMetaForSubtopic(match.main,match.sub,indexData):null,active=isTopicAvailable(meta);
        return active
          ? '<button type="button" onclick="LESETEXTE.openAvailableTopic(&#39;'+esc(meta.id)+'&#39;)" class="w-full text-left rounded-lg px-3 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-amber-400" dir="ltr">'+esc(item)+'<span class="float-right text-xs text-emerald-600 dark:text-emerald-400">●</span></button>'
          : '<div aria-disabled="true" class="w-full rounded-lg px-3 py-2 bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-slate-400 dark:text-slate-600 cursor-not-allowed" dir="ltr">'+esc(item)+'</div>';
      }).join("");
      if(q&&!items)return "";
      return '<details class="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-3" '+(q?"open":"")+'><summary class="cursor-pointer flex justify-between gap-3 font-extrabold"><span dir="ltr">Kapitel '+chapter.number+': '+esc(chapter.title)+'</span><span class="text-xs text-slate-500">S. '+(chapter.page||"–")+'</span></summary><div class="mt-3 grid gap-1.5">'+items+'</div></details>';
    }).filter(Boolean).join("");
    host.innerHTML=chapters||'<p class="p-4 text-center text-sm text-slate-500">لا توجد نتائج مطابقة.</p>';
  }
  async function renderBookIndex(){
    at("");
    shell('<p class="p-8 text-center">جاري تحميل فهرس B1...</p>');
    try{
      const [book,catalog,index]=await Promise.all([getB1Index(),getCatalog(),getIndex()]);
      b1IndexData=book;catalogData=catalog;indexData=index;
      shell(indexHeading("B1 Inhaltsverzeichnis","الفهرس العام","openGeneralIndex")+'<p class="text-sm text-slate-500 dark:text-slate-400">فهرس كتاب Spektrum Deutsch B1+ · العناوين الرمادية لم يُضف لها نص بعد.</p><input type="search" id="lesetexteBookIndexSearch" oninput="LESETEXTE.filterBookIndex(this.value)" placeholder="ابحث في فهرس B1..." class="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"><div id="lesetexteBookIndexResults" class="grid gap-3"></div>');
      renderBookIndexResults("");
    }catch(e){shell(indexHeading("B1 Inhaltsverzeichnis","الفهرس العام","openGeneralIndex")+'<p class="p-5 rounded-xl bg-red-50 text-red-700">'+esc(e.message)+'</p>');}
  }
  function filterBookIndex(query){renderBookIndexResults(query);}
  // Each Lesetext page has its own address (#/lesetexte/topic/text), used by reload and Back.
  const at=lesson=>{window.SPEKTRUM_LESSON=lesson;window.spektrumRecordView?.();};
  const SCROLL="spektrum-lese-scroll",scroller=()=>$("mainContentArea")||document.scrollingElement;
  window.addEventListener("pagehide",()=>{try{sessionStorage.setItem(SCROLL,JSON.stringify([window.SPEKTRUM_LESSON||"",scroller().scrollTop]));}catch{}});
  async function render(){
    const lesson=window.SPEKTRUM_LESSON||"",[topic,text,quiz]=lesson.split("/");
    try{
      if(topic==="all")await renderGeneralIndex();
      else if(text){await openText(topic,text,!quiz);if(quiz&&currentText)startQuiz();}
      else if(topic)await openTopic(topic);
      else await renderBookIndex();
    }catch{await renderBookIndex();}
    try{const saved=JSON.parse(sessionStorage.getItem(SCROLL));if(saved&&saved[0]===lesson){sessionStorage.removeItem(SCROLL);scroller().scrollTop=saved[1];}}catch{}
  }
  async function openAvailableTopic(id){
    const meta=(await getIndex()).topics.find(t=>t.id===id);
    if(!isTopicAvailable(meta))return;
    const data=await getTopic(meta);
    if(data.texts.length===1)openText(id,data.texts[0].id);
    else openTopic(id);
  }
  function openBookIndex(){renderBookIndex();}
  function openGeneralIndex(){renderGeneralIndex();}
  async function refreshIndex(){indexData=null;topicData=null;catalogData=null;return renderGeneralIndex();}
  async function openTopic(id){
    const meta=(await getIndex()).topics.find(t=>t.id===id);if(!meta)return;
    const d=await getTopic(meta),s=state();at(id);
    const cards=d.texts.map(t=>{const done=s.completed.includes(id+":"+t.id);return '<button onclick="LESETEXTE.openText(\''+esc(id)+'\',\''+esc(t.id)+'\')" class="text-right p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"><b class="de-text">'+esc(t.titleDe||t.id)+'</b><span class="float-left">'+(done?"✓":"›")+'</span><p class="ar-text text-sm text-slate-500 mt-1">'+esc(t.titleAr||"")+'</p></button>';}).join("");
    shell(heading(d.titleDe||meta.titleDe,'LESETEXTE.render()')+'<div class="grid sm:grid-cols-2 gap-3">'+cards+'</div>');
  }
  function trans(ar,id){return ar?'<div data-lese-trans="'+esc(id)+'" class="'+(showAll?"":"hidden ")+'ar-text text-sm text-slate-500 dark:text-slate-400 mt-2">'+esc(ar)+'</div>':"";}
  // Markdown exactly as written in the lesson file. Everything is escaped before any tag is added.
  // ponytail: headings, lists, tables, bold and italic only (no links, images or nesting).
  // A line reads right-to-left when it is mostly Arabic, even if it starts with a German word.
  function dirOf(t){const s=String(t||"");if(/^\*\*[A-Za-zÀ-ɏ][^*]*\*\* +[—–]/.test(s))return "ltr";return (s.match(/[\u0600-\u06FF]/g)||[]).length>(s.match(/[A-Za-zÀ-ɏ]/g)||[]).length?"rtl":"ltr";}
  function renderMarkdown(md){
    let shade=0; // Book Maker look: every bold or italic phrase gets the next highlighter colour
    const inline=t=>esc(t).replace(/\*\*(.+?)\*\*|\*([^*]+)\*/g,(_,b,i)=>'<'+(b?"b":"em")+' class="lese-hl hl-'+(shade++%6)+'" dir="auto">'+(b||i)+'</'+(b?"b":"em")+'>');
    const cells=l=>l.trim().replace(/^\||\|$/g,"").split("|").map(x=>x.trim());
    let html="",open="";
    const into=tag=>{if(open===tag)return;if(open)html+=open==="table"?"</table></div>":"</ul>";open=tag;if(tag)html+=tag==="table"?'<div class="overflow-x-auto"><table class="w-full text-sm">':'<ul class="list-disc list-inside space-y-1">';};
    for(const raw of String(md||"").split("\n")){
      const line=raw.trim(),h=line.match(/^#{1,6}\s+(.*)$/),li=line.match(/^[-*]\s+(.*)$/);
      if(line.startsWith("|")){into("table");const c=cells(line);if(!c.every(x=>/^:?-{2,}:?$/.test(x)))html+='<tr>'+c.map(x=>'<td dir="'+dirOf(x)+'">'+inline(x)+'</td>').join("")+"</tr>";}
      else if(li){into("ul");html+='<li dir="'+dirOf(li[1])+'">'+inline(li[1])+"</li>";}
      else{into("");if(h)html+='<h4 dir="'+dirOf(h[1])+'">'+esc(h[1])+"</h4>";else if(line)html+='<p'+(/^\*\*(Hinweis|Merke|Tipp|Achtung|ملاحظة|تنبيه)/i.test(line)?' class="lese-note"':"")+' dir="'+dirOf(line)+'">'+inline(line)+"</p>";else html+='<div class="h-1"></div>';}
    }
    into("");return html;
  }
  // One bookmark button for texts and sentences, filled when saved (same icon as the rest of the site).
  function bookmarkButton(on,action,label){return '<button type="button" onclick="'+action+'" aria-pressed="'+on+'" aria-label="'+label+'" title="'+label+'" class="no-print w-10 h-10 rounded-xl border border-amber-300 shrink-0 text-amber-500"><i class="'+(on?"fa-solid":"fa-regular")+' fa-bookmark" aria-hidden="true"></i></button>';}
  function renderBlock(b,i,allBlocks){
    const id=b.id||("block-"+i),type=b.type||"paragraph",palette=({paragraph:"text",text:"text",sentence_analysis:"sentence",vocabulary:"vocab",vocab:"vocab",adjective_analysis:"adjective",grammar:"grammar",redemittel:"redemittel",reading:"reading",speaking:"speaking"})[type==="markdown"?b.style:type]||"text",sentenceTone=type==="sentence_analysis"?" lese-sentence-tone-"+(((allBlocks||[]).slice(0,i).filter(x=>x.type==="sentence_analysis").length%6)+1):"",card="lese-block lese-block--"+palette+sentenceTone+" p-4 sm:p-5 rounded-2xl border bg-white dark:bg-slate-800 break-inside-avoid";
    const headingText=title=>title?'<h3 class="font-extrabold text-base mb-3">'+esc(title)+'</h3>':"";
    const transButton=key=>'<button aria-label="إظهار الترجمة" title="إظهار/إخفاء الترجمة" onclick="LESETEXTE.toggleOne(\''+esc(key)+'\')" class="w-8 h-8 rounded-lg border shrink-0"><i class="fa-solid fa-language"></i></button>';
    const transText=(value,key)=>value?'<div data-lese-trans="'+esc(key)+'" class="ar-text text-sm text-slate-500 dark:text-slate-400 mt-2 '+(showAll?"":"hidden")+'">'+esc(value)+'</div>':"";
    if(type==="markdown")return '<section class="'+card+'">'+headingText(b.title)+'<div class="space-y-1 leading-relaxed" style="text-align:start">'+renderMarkdown(b.markdown)+'</div></section>';
    if(type==="vocabulary"||type==="vocab"){
      const rows=(b.words||b.items||[]).map(w=>{
        const details=[w.article,w.wordType,w.genus,w.plural?("Plural: "+w.plural):""].filter(Boolean).join(" · ");
        return '<tr class="border-b border-slate-200 dark:border-slate-700"><td class="p-2"><div class="de-text font-bold" dir="ltr">'+esc(w.word)+'</div><div class="text-xs text-slate-500">'+esc(details)+'</div></td><td class="p-2">'+esc(w.meaningDe||"")+'</td><td class="p-2"><div data-lese-trans="'+esc(id)+'-vocab" class="ar-text '+(showAll?"":"hidden")+'">'+esc(w.meaningAr||w.ar||"")+'</div></td><td class="p-2"><span dir="ltr" class="de-text">'+esc(w.exampleDe||"")+'</span><div data-lese-trans="'+esc(id)+'-vocab" class="ar-text text-xs text-slate-500 '+(showAll?"":"hidden")+'">'+esc(w.exampleAr||"")+'</div><div class="text-xs text-slate-500 mt-1">'+esc(w.usageNote||"")+'</div></td></tr>';
      }).join("");
      return '<section class="lese-vocab-block '+card+'">'+headingText(b.title||"Wortschatz • المفردات")+'<button title="إظهار/إخفاء ترجمة المفردات" onclick="LESETEXTE.toggleOne(this.dataset.translation)" data-translation="'+esc(id)+'-vocab" class="w-8 h-8 rounded-lg border mb-2"><i class="fa-solid fa-language"></i></button><div class="overflow-x-auto"><table class="w-full text-sm"><thead><tr><th class="p-2">الكلمة / النوع</th><th class="p-2">المعنى بالألمانية</th><th class="p-2">المعنى بالعربية</th><th class="p-2">مثال وملاحظة</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>';
    }
    if(type==="sentence_analysis"){
      const examples=(b.newExamples||[]).map((x,n)=>'<div class="mt-3 rounded-xl bg-slate-50 dark:bg-slate-900 p-3"><p class="de-text" dir="ltr">'+esc(x.de)+'</p><p class="ar-text text-sm text-slate-500">'+esc(x.ar)+'</p><p class="text-xs text-brand-700 dark:text-amber-300 mt-1">'+esc(x.focus)+'</p></div>').join("");
      return '<section class="'+card+'">'+headingText(b.title||("Satz für Satz • الجملة "+(i+1)))+'<div class="flex items-start gap-2"><p class="de-text text-lg font-semibold leading-relaxed flex-1" dir="ltr" lang="de">'+esc(b.sentenceDe||"")+'</p>'+(b.translationAr?transButton(id+"-translation"):"")+'</div>'+transText(b.translationAr,id+"-translation")+(b.keyItems?.length?'<div class="mt-3"><h4>الشرح</h4><ul class="lese-list">'+b.keyItems.map(x=>'<li dir="'+dirOf(x)+'">'+esc(x)+'</li>').join("")+'</ul></div>':"")+examples+'</section>';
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
    const marked=state().sentenceBookmarks.some(x=>x.blockId===id&&x.textId===currentText.id&&x.topicId===topicData.topicId);
    return '<article class="'+card+(type==="paragraph"?" lese-main-text":"")+'"><h3 class="font-extrabold text-base mb-3 flex items-center justify-between gap-2"><span>'+esc(b.title||"")+'</span>'+bookmarkButton(marked,'LESETEXTE.saveSentence(\''+esc(id)+'\',this)',"حفظ الفقرة")+'</h3>'+'<div class="flex gap-2 items-start"><div class="min-w-0 flex-1"><p class="de-text text-lg sm:text-xl font-semibold leading-relaxed" dir="ltr" lang="de">'+esc(de)+'</p>'+transText(ar,id)+(b.comment?'<div class="mt-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 text-sm">'+esc(b.comment)+'</div>':"")+'</div>'+(ar?transButton(id):"")+'</div></article>';
  }
  async function openText(topicId,textId,draw=true){const meta=(await getIndex()).topics.find(t=>t.id===topicId);const d=await getTopic(meta);currentText=d.texts.find(t=>t.id===textId);if(!currentText){await renderBookIndex();return;}if(draw)renderText();}
  function renderText(){at(topicData.topicId+"/"+currentText.id);const s=state(),key=topicData.topicId+":"+currentText.id,done=s.completed.includes(key),blocks=(currentText.blocks||[]).map(renderBlock).join("");shell(heading(currentText.titleDe||currentText.id,'',bookmarkButton(s.bookmarks.some(x=>x.key===key),'LESETEXTE.saveText(this)',"حفظ النص"))+''+(currentText.introAr?'<p class="ar-text p-4 rounded-xl bg-slate-50 dark:bg-slate-900">'+esc(currentText.introAr)+'</p>':"")+'<div class="space-y-3">'+blocks+'</div><div class="no-print p-4 rounded-xl border flex flex-wrap items-center justify-center gap-3" dir="ltr"><button type="button" onclick="LESETEXTE.startQuiz()" class="px-4 py-2 rounded-lg bg-brand-700 text-white font-bold">'+(s.attempts[key]?.length?"Test wiederholen":"Test starten")+'</button><button onclick="LESETEXTE.complete()" class="px-4 py-2 rounded-lg '+(done?"bg-emerald-700 text-white":"bg-slate-100 dark:bg-slate-700")+'">'+(done?"Erledigt ✓":"Als erledigt markieren")+'</button></div>');}
  function toggleOne(id){document.querySelectorAll('[data-lese-trans="'+CSS.escape(id)+'"]').forEach(el=>el.classList.toggle("hidden"));}
  function updateGlobalTranslationButton(){const btn=$("lesetexteSidebarTranslations");if(!btn)return;const label=showAll?"Übersetzung ausblenden":"Übersetzung anzeigen";btn.title=label;btn.setAttribute("aria-label",label);const text=btn.querySelector(".lesetexte-translation-label");if(text)text.textContent=label;}function setSidebarControl(active){const btn=$("lesetexteSidebarTranslations");if(!btn)return;btn.classList.toggle("hidden",!active);updateGlobalTranslationButton();}function toggleAll(){showAll=!showAll;document.querySelectorAll("[data-lese-trans]").forEach(el=>el.classList.toggle("hidden",!showAll));updateGlobalTranslationButton();if(currentText)renderText();}
  function complete(){const s=state(),k=topicData.topicId+":"+currentText.id,i=s.completed.indexOf(k);if(i<0)s.completed.push(k);else s.completed.splice(i,1);s.completedUpdatedAt=Date.now();saveState(s);renderText();}
  // Adds the item or removes it, then repaints the button that was tapped.
  function toggleSaved(list,same,item,button){
    const s=state(),at=s[list].findIndex(same);
    if(at<0)s[list].push(item);else s[list].splice(at,1);
    s.bookmarksUpdatedAt=Date.now();saveState(s);
    if(button){button.setAttribute("aria-pressed",at<0);button.querySelector("i").className=(at<0?"fa-solid":"fa-regular")+" fa-bookmark";}
    window.showToast?.(at<0?"تم الحفظ.":"تم إلغاء الحفظ.");
  }
  function saveText(button){const k=topicData.topicId+":"+currentText.id;toggleSaved("bookmarks",x=>x.key===k,{key:k,topicId:topicData.topicId,textId:currentText.id,title:currentText.titleDe||currentText.id},button);}
  function saveSentence(id,button){const b=currentText.blocks.find((x,i)=>(x.id||"block-"+i)===id);if(!b)return;toggleSaved("sentenceBookmarks",x=>x.blockId===id&&x.textId===currentText.id&&x.topicId===topicData.topicId,{topicId:topicData.topicId,textId:currentText.id,blockId:id,sentence:b.de||b.textDe||b.sentenceDe||""},button);}
  function startQuiz(){
    const questions=currentText?.quiz||[];
    if(questions.length!==10){window.showToast?.("الاختبار يجب أن يحتوي على 10 أسئلة بالضبط.");return;}
    at(topicData.topicId+"/"+currentText.id+"/quiz");
    quizSession={questions,index:0,answers:Array(questions.length).fill(null),submitted:false,correct:0};
    renderQuizPage();
  }
  function optionLabel(option){return typeof option==="string"?option:(option?.de||option?.text||option?.label||"");}
  function optionArabic(option){return typeof option==="string"?"":(option?.ar||"");}
  function correctIndex(question){const raw=question.correctIndex??question.correct??0;return Number.isInteger(Number(raw))?Number(raw):0;}
  function renderQuizPage(){
    if(!quizSession)return;
    const questions=quizSession.questions;
    const cards=questions.map((q,qi)=>{
      const options=(q.options||[]).map((option,oi)=>{
        const selected=quizSession.answers[qi]===oi;
        return '<button type="button" class="lese-quiz-option '+(selected?'is-selected':'')+'" data-lese-option="'+oi+'" aria-pressed="'+selected+'" onclick="LESETEXTE.chooseAnswer('+qi+','+oi+')"><span class="w-6 h-6 rounded-full border flex items-center justify-center text-xs font-extrabold shrink-0">'+String.fromCharCode(65+oi)+'</span><span class="min-w-0"><span class="de-text block" dir="ltr">'+esc(optionLabel(option))+'</span>'+(optionArabic(option)?'<span class="ar-text block text-sm mt-1">'+esc(optionArabic(option))+'</span>':'')+'</span></button>';
      }).join("");
      const feedback=quizSession.submitted?renderQuestionFeedback(q,qi):"";
      return '<article class="lese-quiz-question space-y-3" id="lese-quiz-question-'+qi+'" data-quiz-question="'+qi+'"><div class="flex items-start justify-between gap-3"><span class="lese-block-tag">السؤال '+(qi+1)+' من '+questions.length+'</span></div><h2 class="font-extrabold text-base sm:text-lg de-text" dir="ltr">'+esc(q.questionDe||q.question||"")+'</h2>'+(q.questionAr?'<p class="ar-text text-sm">'+esc(q.questionAr)+'</p>':'')+'<div class="grid gap-2">'+options+'</div>'+feedback+'</article>';
    }).join("");
    const answered=quizSession.answers.filter(x=>x!==null).length;
    const top=heading("اختبار: "+(currentText.titleDe||""),'LESETEXTE.renderText()').replace('<h1 ','<h1 dir="rtl" ');
    const progress='<div class="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"><span class="text-sm font-bold">إجاباتك</span><span id="lese-quiz-progress" class="text-xs text-slate-500">'+answered+' / '+questions.length+' أسئلة مجابة</span></div>';
    const action=quizSession.submitted
      ? '<button type="button" onclick="LESETEXTE.startQuiz()" class="px-4 py-3 rounded-xl bg-brand-700 text-white font-bold">Test wiederholen</button>'
      : '<div class="space-y-2"><p id="lese-quiz-warning" class="text-sm text-amber-700 dark:text-amber-300" aria-live="polite"></p><button type="button" onclick="LESETEXTE.submitQuiz()" class="px-5 py-3 rounded-xl bg-brand-700 text-white font-extrabold">إنهاء الاختبار وتصحيح الإجابات</button></div>';
    const summary=quizSession.submitted?'<section class="rounded-2xl border p-5 text-center bg-white dark:bg-slate-800"><div class="text-4xl font-extrabold">'+Math.round(quizSession.correct/questions.length*100)+'%</div><p class="font-bold mt-1">'+quizSession.correct+' من '+questions.length+' إجابات صحيحة</p></section>':"";
    shell(top+progress+summary+'<div class="grid gap-3">'+cards+'</div><div class="flex justify-end">'+action+'</div>');
  }
  function chooseAnswer(questionIndex,optionIndex){
    if(!quizSession||quizSession.submitted)return;
    const q=quizSession.questions[questionIndex];
    if(!q||!Array.isArray(q.options)||!q.options[optionIndex])return;
    quizSession.answers[questionIndex]=optionIndex;
    const card=$("lese-quiz-question-"+questionIndex);
    if(card)card.querySelectorAll("[data-lese-option]").forEach(button=>{
      const selected=Number(button.dataset.leseOption)===optionIndex;
      button.classList.toggle("is-selected",selected);
      button.setAttribute("aria-pressed",String(selected));
    });
    const progress=$("lese-quiz-progress");
    if(progress)progress.textContent=quizSession.answers.filter(x=>x!==null).length+" / "+quizSession.questions.length+" أسئلة مجابة";
    const warning=$("lese-quiz-warning");if(warning)warning.textContent="";
  }
  function renderQuestionFeedback(question,index){
    const chosen=quizSession.answers[index],correct=correctIndex(question),ok=chosen===correct;
    const chosenOption=question.options?.[chosen],correctOption=question.options?.[correct];
    const explanation=question.explanationAr||question.explanationDe||question.explain||question.explanation||"";
    return '<div class="mt-3 p-3 rounded-xl '+(ok?'lese-quiz-result-correct':'lese-quiz-result-wrong')+'"><b>'+(ok?'إجابة صحيحة ✓':'إجابة غير صحيحة')+'</b><p class="text-sm mt-2"><strong>إجابتك:</strong> <span class="de-text" dir="ltr">'+esc(optionLabel(chosenOption))+'</span></p><p class="text-sm mt-1"><strong>الإجابة الصحيحة:</strong> <span class="de-text" dir="ltr">'+esc(optionLabel(correctOption))+'</span>'+(optionArabic(correctOption)?'<span class="ar-text block">'+esc(optionArabic(correctOption))+'</span>':'')+'</p>'+(explanation?'<p class="text-sm mt-2">'+esc(explanation)+'</p>':'')+'</div>';
  }
  function submitQuiz(){
    if(!quizSession||quizSession.submitted)return;
    const unanswered=quizSession.answers.findIndex(answer=>answer===null);
    if(unanswered!==-1){
      const warning=$("lese-quiz-warning");if(warning)warning.textContent="لسه فيه "+quizSession.answers.filter(x=>x===null).length+" أسئلة من غير إجابة.";
      $("lese-quiz-question-"+unanswered)?.scrollIntoView({behavior:"smooth",block:"center"});
      return;
    }
    quizSession.correct=quizSession.questions.reduce((total,q,index)=>total+(quizSession.answers[index]===correctIndex(q)?1:0),0);
    quizSession.submitted=true;
    const score=quizSession.correct,total=quizSession.questions.length,percent=Math.round(score/total*100);
    const st=state(),key=topicData.topicId+":"+currentText.id;
    (st.attempts[key]||=[]).push({correct:score,total,percent,createdAt:Date.now()});
    // Handing in the test marks the text as done.
    if(!st.completed.includes(key)){st.completed.push(key);st.completedUpdatedAt=Date.now();}
    saveState(st);
    renderQuizPage();
    const viewport=$("contentViewport");if(viewport)viewport.scrollTo({top:0,behavior:"smooth"});
  }
  function answer(optionIndex){if(quizSession)chooseAnswer(quizSession.index||0,optionIndex);}
  function next(){submitQuiz();}
  
  
  
  // Print choices as [name, label, default, allowed values or [min, max]]; remembered per browser.
  const PRINT_KEY="lesetextePrint2",PRINT_FIELDS=[
    ["orientation","اتجاه الصفحة","portrait",{portrait:"بالطول",landscape:"بالعرض"}],
    ["columns","عدد الأعمدة","1",{1:"1",2:"2",3:"3"}],
    ["text","خط النص العادي (pt)",11,[7,20]],
    ["sub","خط العناوين الفرعية (pt)",13,[8,26]],
    ["main","خط العنوان الرئيسي (pt)",18,[10,36]],
    ["pages","ادمج في عدد صفحات (0 = بدون)",0,[0,20]],
    ["whole","البلوكات","no",{no:"تتقسم",yes:"متتقسمش"}]];
  function printSettings(raw){
    return Object.fromEntries(PRINT_FIELDS.map(([name,,fallback,allowed])=>{const v=raw?.[name];
      if(Array.isArray(allowed))return [name,Number(v)?Math.min(allowed[1],Math.max(allowed[0],Number(v))):fallback];
      return [name,Object.hasOwn(allowed,v)?String(v):fallback];}));
  }
  // Lays the print CSS out on sheets: a fixed-height column box spills extra columns sideways, one box width per page.
  function drawPreview(frame,html,o,measureOnly){
    const doc=frame.contentDocument,wide=o.orientation==="landscape",w=(wide?297:210)-18,h=(wide?210:297)-18;
    if(!doc?.getElementById("lesePreviewCss"))return;
    doc.getElementById("lesePreviewCss").textContent=printCss(o).replace(/@page\{[^}]*\}/,"").replace("body.lesetexte-printing>.lese-print{",".lese-print{").replace("@media print","@media all")
      +'html,body{margin:0;height:auto!important;overflow:auto!important;background:#94a3b8!important}.sheet{width:'+(w+18)+'mm;height:'+(h+18)+'mm;padding:9mm;box-sizing:border-box;background:#fff;margin:0 auto 5mm;direction:ltr}.clip{width:'+w+'mm;height:'+h+'mm;overflow:hidden}.clip>.lese-print{display:block!important;width:'+w+'mm;height:'+h+'mm;column-fill:auto}';
    doc.body.style.zoom=1;doc.body.innerHTML='<div class="sheet"><div class="clip"><main class="lese-print">'+html+'</main></div></div>';
    const sheet=doc.body.firstChild,page=sheet.querySelector("main"),width=page.offsetWidth,gap=width*7/w,count=Math.max(1,Math.ceil((page.scrollWidth+gap-1)/(width+gap)));
    if(measureOnly)return count;
    for(let n=1;n<count;n++){const copy=sheet.cloneNode(true);copy.querySelector("main").style.transform="translateX(-"+n*(width+gap)+"px)";doc.body.appendChild(copy);}
    doc.body.style.zoom=Math.min(1,frame.clientWidth*.94/sheet.offsetWidth);
    frame.style.height="0";frame.style.height=doc.documentElement.scrollHeight+"px";
    return count;
  }
  // Largest font that fits the wanted page count, trying 1 to 3 columns (fewer wins a tie).
  function fitToPages(frame,html,o){
    const sized=(columns,text)=>({...o,columns:String(columns),text,sub:Math.round(text*13/11*2)/2,main:Math.round(text*18/11*2)/2});
    let best=null;
    for(const columns of [1,2,3]){
      // half-point steps from 6pt to 20pt
      let low=12,high=40,found=0;
      while(low<=high){const mid=(low+high)>>1;if(drawPreview(frame,html,sized(columns,mid/2),true)<=o.pages){found=mid/2;low=mid+1;}else high=mid-1;}
      if(found&&(!best||found>best.text))best=sized(columns,found);
    }
    return best||sized(3,6);
  }
  // Whole blocks leave gaps; a slightly smaller font (1.5pt at most) often closes a page.
  function closeGaps(frame,html,o){
    let best=o,fewest=drawPreview(frame,html,o,true);
    for(const step of [.5,1,1.5]){
      const smaller={...o,text:o.text-step,sub:o.sub-step,main:o.main-step},pages=drawPreview(frame,html,smaller,true);
      if(pages<fewest){best=smaller;fewest=pages;}
    }
    return best;
  }
  function askPrint(source){
    let saved;try{saved=JSON.parse(localStorage.getItem(PRINT_KEY));}catch{}
    const now=printSettings(saved),dialog=document.createElement("dialog"),box="w-20 p-1 rounded-lg border bg-white dark:bg-slate-900";
    // Full screen, so it reads as a page. The phone's back button closes a modal dialog natively.
    // ponytail: no URL of its own, so a reload returns to the text; add a route if that matters.
    dialog.style.cssText="width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0";
    dialog.className="bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100";dialog.dir="rtl";dialog.setAttribute("aria-label","إعدادات الطباعة");
    dialog.innerHTML='<form method="dialog" style="display:flex;flex-direction:column;height:100%;box-sizing:border-box;padding:12px;gap:8px"><div class="flex items-center justify-between gap-2"><button value="cancel" formnovalidate class="px-4 py-2 rounded-lg border">رجوع</button><h2 class="font-extrabold">معاينة الطباعة</h2><button value="print" class="px-4 py-2 rounded-lg bg-brand-700 text-white font-bold">طباعة</button></div><div class="text-xs" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px">'+PRINT_FIELDS.map(([name,label,,allowed])=>'<label class="flex items-center justify-between gap-2"><span>'+label+'</span>'+(Array.isArray(allowed)?'<input type="number" name="'+name+'" min="'+allowed[0]+'" max="'+allowed[1]+'" value="'+now[name]+'" class="'+box+'">':'<select name="'+name+'" class="'+box+'">'+Object.entries(allowed).map(([v,text])=>'<option value="'+v+'"'+(v===now[name]?" selected":"")+'>'+text+'</option>').join("")+'</select>')+'</label>').join("")+'</div><p class="text-xs text-slate-500" aria-live="polite">جاري تجهيز المعاينة…</p><div data-lese-scroll tabindex="0" class="rounded-lg border" style="flex:1;min-height:0;overflow:auto;touch-action:pan-y;overscroll-behavior:contain"><iframe title="معاينة الطباعة" scrolling="no" tabindex="-1" style="display:block;width:100%;border:0;pointer-events:none"></iframe></div></form>';
    const form=dialog.querySelector("form"),frame=dialog.querySelector("iframe"),info=dialog.querySelector("p");
    const chosen=()=>printSettings(Object.fromEntries(new FormData(form)));
    let html="",loaded=false,timer;
    let used=null;
    const draw=()=>{if(!html||!loaded||!dialog.isConnected)return;const wanted=chosen();used=wanted.pages?fitToPages(frame,html,wanted):wanted.whole==="yes"?closeGaps(frame,html,wanted):wanted;const pages=drawPreview(frame,html,used);
      if(pages)info.textContent="معاينة تقريبية • عدد الصفحات: "+pages+(used!==wanted?" • أعمدة: "+used.columns+" • خط: "+used.text+(wanted.pages&&pages>wanted.pages?" • المحتوى أكبر من العدد المطلوب":""):"");};
    form.addEventListener("input",()=>{clearTimeout(timer);timer=setTimeout(draw,400);});
    frame.addEventListener("load",()=>{loaded=true;draw();frame.contentDocument?.fonts?.ready.then(draw);});
    frame.srcdoc='<!doctype html><html '+[...document.documentElement.attributes].map(a=>a.name+'="'+esc(a.name==="class"?a.value.replace(/\bdark\b/g,""):a.value)+'"').join(" ")+'><meta charset="utf-8">'+[...document.querySelectorAll('link[rel="stylesheet"],style')].map(e=>e.outerHTML).join("")+'<style id="lesePreviewCss"></style><body></body>';
    Promise.resolve(source()).then(raw=>{const box=document.createElement("div");box.innerHTML=raw;box.querySelectorAll("button,.no-print").forEach(e=>e.remove());html=box.innerHTML;draw();}).catch(()=>{info.textContent="تعذر تجهيز المعاينة.";});
    // Apply a change still waiting on the timer while the preview is visible and measurable.
    form.addEventListener("submit",e=>{if(e.submitter?.value==="print"){clearTimeout(timer);draw();}});
    dialog.addEventListener("close",()=>{
      const options=chosen(),ok=dialog.returnValue==="print";
      clearTimeout(timer);dialog.remove();if(!ok||!html)return;
      try{localStorage.setItem(PRINT_KEY,JSON.stringify(options));}catch{}
      printHtml(html,used||options);
    });
    document.body.appendChild(dialog);dialog.showModal();
  }
  // Blocks may break across columns and pages so the text flows without gaps.
  // The browser still splits a block that is taller than a whole column, so its lines and rows are kept whole too.
  const KEEP_WHOLE='.lese-print article,.lese-print .lese-block,.lese-print ul,.lese-print li,.lese-print p,.lese-print .lese-note{break-inside:avoid!important;page-break-inside:avoid!important}';
  function printCss(o){return (o.whole==="yes"?KEEP_WHOLE:"")+'@page{size:A4 '+o.orientation+';margin:9mm}body.lesetexte-printing>*:not(.lese-print){display:none!important}.lese-print{display:none;box-sizing:border-box;width:100%;font-family:Inter,Arial,sans-serif;color:#111;background:#fff;font-size:'+o.text+'pt}.lese-print *{font-size:inherit!important;line-height:1.45!important;break-inside:auto!important;page-break-inside:auto!important}.lese-print h1,.lese-print .lese-print-block>h2{font-size:'+o.main+'pt!important}.lese-print h2,.lese-print h3,.lese-print h4{font-size:'+o.sub+'pt!important;break-after:avoid;page-break-after:avoid}.lese-print .ar-text{font-size:.9em!important}.lese-print .lese-print-block{margin:0 0 .6em}.lese-print article,.lese-print .lese-block{padding:.6em!important;margin:0 0 .6em!important}.lese-print p,.lese-print h1,.lese-print h2,.lese-print h3,.lese-print h4,.lese-print ul,.lese-print div{margin-top:.15em!important;margin-bottom:.15em!important}.lese-print ul{padding:.2em 1.4em!important}.lese-print li{margin:0!important}.lese-print h3,.lese-print h4{padding-bottom:0!important}.lese-print .lese-note{padding:.3em .6em!important}.lese-print p{orphans:2;widows:2}.lese-print .reveal-on-scroll{transform:none!important;opacity:1!important;will-change:auto!important;transition:none!important;animation:none!important}.lese-print table{width:100%;border-collapse:collapse}.lese-print thead{display:table-header-group}.lese-print tr{break-inside:avoid!important;page-break-inside:avoid!important}.lese-print td,.lese-print th{padding:3px}.lese-print [data-lese-trans]{display:block!important}@media print{body.lesetexte-printing>.lese-print{display:block;column-count:'+o.columns+';column-gap:7mm}.lese-print,.lese-print *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;box-shadow:none!important}html,body.lesetexte-printing{background:#fff!important}}';}
  function printHtml(html,options){
    const root=document.createElement("main");root.className="lese-print";root.innerHTML=html;root.querySelectorAll("button").forEach(b=>b.remove());
    const style=document.createElement("style");
    style.textContent=printCss(options);
    document.head.appendChild(style);document.body.appendChild(root);document.body.classList.add("lesetexte-printing");
    // paper is always light
    const dark=document.documentElement.classList.contains("dark");document.documentElement.classList.remove("dark");
    const cleanup=()=>{document.body.classList.remove("lesetexte-printing");root.remove();style.remove();if(dark)document.documentElement.classList.add("dark");window.removeEventListener("afterprint",cleanup);clearTimeout(cleanupTimer);};
    window.addEventListener("afterprint",cleanup);const cleanupTimer=setTimeout(cleanup,60000);window.print();
  }
  function currentHtml(){const root=$("contentViewport").cloneNode(true);root.querySelectorAll("button,.no-print").forEach(b=>b.remove());root.querySelectorAll("[data-lese-trans]").forEach(e=>e.classList.remove("hidden"));return root.innerHTML;}
  // Called by the sidebar "Als PDF speichern" button; false lets the site print the index pages.
  function printView(){const [topic,text]=(window.SPEKTRUM_LESSON||"").split("/");if(text&&currentText){askPrint(currentHtml);return true;}if(topic&&topic!=="all"){askPrint(()=>topicHtml(topic));return true;}return false;}
  async function topicHtml(id){const meta=(await getIndex()).topics.find(t=>t.id===id);if(!meta)throw new Error("topic");const d=await getTopic(meta);return d.texts.map(t=>'<section class="lese-print-block"><h2 class="de-text text-xl font-extrabold mb-3">'+esc(t.titleDe||t.id)+'</h2>'+((t.blocks||[]).map((b,i,allBlocks)=>renderBlock(b,i,allBlocks)).join(""))+'</section>').join("");}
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
    try{const d=await getIndex(true);select.innerHTML='<option value="">اختر الموضوع</option>'+d.topics.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.titleDe||t.id)+'</option>').join("");status.textContent="تم تحميل "+d.topics.length+" موضوع.";}catch(e){status.textContent=e.message;}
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
      if(["sentence_analysis","adjective_analysis","grammar","redemittel","reading","speaking","markdown"].includes(b.type)){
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
  async function installAdmin(){const select=$("addContentType");if(!select||$("addPane_lesetexte"))return;const pane=document.createElement("div");pane.id="addPane_lesetexte";pane.className="hidden rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3";pane.innerHTML='<b>إدارة Lesetexte</b><div class="flex flex-wrap gap-2"><button type="button" id="leseAdminNewTopic" class="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs">+ موضوع جديد</button><button type="button" id="leseAdminNewText" class="px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs">+ نص جديد</button></div><b>استيراد Lesetexte</b><p class="text-xs text-slate-500">ارفع JSON شاملًا. تُضاف النصوص الجديدة فقط، وتُقسّم تلقائيًا إلى index.json وملف مستقل لكل موضوع.</p><input id="lesetexteUpload" type="file" accept=".json,application/json" class="block text-xs"><textarea id="lesetexteJson" rows="9" dir="ltr" class="w-full p-3 rounded-xl border bg-slate-50 dark:bg-slate-900 font-mono text-xs" placeholder=\'{"type":"lesetexte-import","topics":[{"id":"topic-01","titleDe":"...","texts":[{"id":"text-01","titleDe":"...","blocks":[],"quiz":[]}]}]}\'></textarea><button type="button" id="lesetexteValidate" class="px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs">معاينة والتحقق</button><div id="lesetexteStatus" class="text-xs"></div>';pane.insertAdjacentHTML("beforeend","<div class=\"mt-5 pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3\"><b>إدارة النصوص الموجودة</b><div class=\"flex flex-wrap gap-2\"><button type=\"button\" id=\"leseAdminLoad\" class=\"px-3 py-2 rounded-lg bg-slate-700 text-white text-xs\">تحميل الموضوعات</button><select id=\"leseAdminTopic\" class=\"min-w-0 flex-1 p-2 rounded-lg border bg-white dark:bg-slate-900 text-xs\"><option value=\"\">اختر الموضوع</option></select><select id=\"leseAdminText\" class=\"min-w-0 flex-1 p-2 rounded-lg border bg-white dark:bg-slate-900 text-xs\"><option value=\"\">اختر النص</option></select></div><textarea id=\"leseAdminEditor\" rows=\"12\" dir=\"ltr\" class=\"w-full p-3 rounded-xl border bg-slate-50 dark:bg-slate-900 font-mono text-xs\" placeholder=\"اختر نصًا لتحرير بياناته الكاملة بصيغة JSON.\"></textarea><div class=\"flex flex-wrap gap-2\"><button type=\"button\" id=\"leseAdminSave\" class=\"px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs\">حفظ تعديل النص</button><button type=\"button\" id=\"leseAdminDeleteText\" class=\"px-3 py-2 rounded-lg bg-red-600 text-white text-xs\">حذف النص</button><button type=\"button\" id=\"leseAdminDeleteTopic\" class=\"px-3 py-2 rounded-lg bg-red-800 text-white text-xs\">حذف الموضوع بالكامل</button></div><div id=\"leseAdminStatus\" class=\"text-xs text-slate-500\" aria-live=\"polite\"></div></div>");const editor=$("leseAdminEditor"),visual=document.createElement("div");visual.id="leseAdminVisual";visual.className="space-y-3";editor?.insertAdjacentElement("beforebegin",visual);if(editor){const details=document.createElement("details");details.className="rounded-xl border border-slate-200 dark:border-slate-700 p-3";const summary=document.createElement("summary");summary.className="cursor-pointer text-xs font-bold";summary.textContent="محرر JSON المتقدم (اختياري)";editor.parentNode.insertBefore(details,editor);details.appendChild(summary);details.appendChild(editor);}const target=$("addLessonModalBackdrop")?.querySelector(".p-6.overflow-y-auto");if(!target)return;target.appendChild(pane);const originalToggle=window.toggleAddContentType;if(typeof originalToggle==="function")window.toggleAddContentType=function(){originalToggle.apply(this,arguments);const active=select.value==="lesetexte";pane.classList.toggle("hidden",!active);if(active){$("addTargetChapterWrap")?.classList.add("hidden");$("addPositionWrap")?.classList.add("hidden");}};const originalSubmit=window.submitAddContent;if(typeof originalSubmit==="function")window.submitAddContent=function(){if(select.value==="lesetexte")return saveImport();return originalSubmit.apply(this,arguments);};$("lesetexteUpload").addEventListener("change",e=>{const f=e.target.files?.[0];if(!f)return;const rd=new FileReader();rd.onload=()=>{$("lesetexteJson").value=String(rd.result||"");validateImport();};rd.readAsText(f);});$("lesetexteValidate").addEventListener("click",validateImport);$("leseAdminNewTopic").addEventListener("click",createAdminTopic);$("leseAdminNewText").addEventListener("click",createAdminText);$("leseAdminLoad").addEventListener("click",loadAdminTopics);$("leseAdminTopic").addEventListener("change",loadAdminTexts);$("leseAdminText").addEventListener("change",loadAdminTextEditor);$("leseAdminSave").addEventListener("click",saveAdminText);$("leseAdminDeleteText").addEventListener("click",deleteAdminText);$("leseAdminDeleteTopic").addEventListener("click",deleteAdminTopic);}
  function validateTextObject(x){
    if(!x||typeof x!=="object"||!x.id||!Array.isArray(x.blocks))throw Error("كل نص يحتاج id وblocks.");
    if(!Array.isArray(x.quiz)||x.quiz.length!==10)throw Error("كل نص يجب أن يحتوي على 10 أسئلة بالضبط.");
    const blockIds=new Set(),allowedBlocks=new Set(["paragraph","vocabulary","vocab","sentence_analysis","adjective_analysis","grammar","redemittel","reading","speaking","markdown"]);
    x.blocks.forEach((b,i)=>{
      if(!b||typeof b!=="object")throw Error("أحد أجزاء النص غير صالح.");
      const blockId=b.id||("block-"+i),blockType=b.type||"paragraph";
      if(!allowedBlocks.has(blockType))throw Error("نوع جزء غير مدعوم في الجزء "+(i+1)+": "+blockType);
      if(blockIds.has(blockId))throw Error("معرّف جزء مكرر: "+blockId);blockIds.add(blockId);
      if(blockType==="sentence_analysis"&&(!b.sentenceDe||!b.translationAr||!Array.isArray(b.newExamples)||b.newExamples.length<1||b.newExamples.length>2))throw Error("بيانات تحليل الجملة غير مكتملة في الجزء "+(i+1)+".");
      if((blockType==="vocabulary"||blockType==="vocab")&&!Array.isArray(b.words||b.items))throw Error("قسم المفردات يحتاج قائمة كلمات.");
      if(blockType==="markdown"&&typeof b.markdown!=="string")throw Error("نص القسم غير موجود في الجزء "+(i+1)+".");
      if(blockType==="redemittel"&&b.items!==undefined&&!Array.isArray(b.items))throw Error("قائمة Redemittel غير صالحة.");
      if(blockType==="grammar"&&Object.prototype.hasOwnProperty.call(b,"explanationAr")&&!b.explanationAr)throw Error("شرح القاعدة غير موجود في الجزء "+(i+1)+".");
    });
    if(x.lessonData?.level&&(x.lessonData.level.text!=="B1"||x.lessonData.level.explanation!=="A1"))throw Error("مستوى الدرس يجب أن يكون B1 والشرح العربي A1.");
    x.quiz.forEach((q,i)=>{
      if(!q||!(q.questionDe||q.question)||!Array.isArray(q.options)||q.options.length<2)throw Error("السؤال "+(i+1)+" يحتاج نصًا واختيارين على الأقل.");
      const correct=Number(q.correctIndex??q.correct);
      if(!Number.isInteger(correct)||correct<0||correct>=q.options.length)throw Error("مؤشر الإجابة الصحيحة غير صالح في السؤال "+(i+1)+".");
      if(!(q.explanationAr||q.explanationDe||q.explain||q.explanation))throw Error("أضف تفسير الإجابة للسؤال "+(i+1)+".");
      if(q.options.some(o=>!(typeof o==="string"||(o&&typeof o==="object"&&(o.de||o.text)))))throw Error("أحد اختيارات السؤال "+(i+1)+" غير صالح.");
    });
  }
  function validateImport(){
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
  async function saveImport(){
    const incoming=validateImport();if(!incoming)return;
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
  window.LESETEXTE={render,openTopic,openText,openAvailableTopic,openBookIndex,openGeneralIndex,refreshIndex,filterBookIndex,renderText,toggleOne,toggleAll,setSidebarControl,complete,saveText,saveSentence,startQuiz,chooseAnswer,submitQuiz,answer,next,printView,renderProgressSummary,adminAddBlock,adminRemoveBlock,adminAddWord,adminRemoveWord};window.renderLesetexteView=render;
  function onReady(){installAdmin();setTimeout(()=>{const btn=$("modeLesetexteBtn");if(btn?.classList.contains("bg-white")){setSidebarControl(true);render();}},0);}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",onReady);else onReady();
})();