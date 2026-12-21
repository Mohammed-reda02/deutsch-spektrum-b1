/* Local dictionary import and merge layer. No AI parsing or semantic inference. */
(function () {
  "use strict";
  const configId = window.SITE_CONFIG && window.SITE_CONFIG.ID ? window.SITE_CONFIG.ID : "SPEKTRUM";
  const STORAGE_KEY = configId + "_DICTIONARY_ADDITIONS_V1";
  const DELETED_KEY = configId + "_DICTIONARY_DELETED_CHAPTERS";
  const clean = (value) => String(value == null ? "" : value).trim();
  const norm = (value) => clean(value).toLocaleLowerCase("de").replace(/\s+/g, " ");
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const store = (() => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}") || {}; } catch (_) { return {}; } })();
  const deletedChapters = (() => { try { return new Set(JSON.parse(localStorage.getItem(DELETED_KEY) || "[]")); } catch (_) { return new Set(); } })();

  function ensureChapter(id) {
    const chapters = window.SPEKTRUM_DICTIONARY.chapters;
    let chapter = chapters.find((item) => item.id === id);
    if (!chapter) {
      chapter = { id, title: id === "general" ? "كلمات عامة" : id.toUpperCase(), words: [], synonymGroups: [] };
      chapters.push(chapter);
    }
    if (!Array.isArray(chapter.words)) chapter.words = [];
    if (!Array.isArray(chapter.synonymGroups)) chapter.synonymGroups = [];
    if (deletedChapters.delete(id)) {
      try { localStorage.setItem(DELETED_KEY, JSON.stringify(Array.from(deletedChapters))); } catch (_) {}
    }
    return chapter;
  }

  function mergeRuleLinks(existing, incoming) {
    const links = [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])];
    const unique = new Map();
    links.forEach((link) => {
      if (!link || !clean(link.chapterId) || !Number.isInteger(Number(link.ruleIndex)) || Number(link.ruleIndex) < 0) return;
      const normalized = { chapterId: clean(link.chapterId).toLowerCase(), ruleIndex: Number(link.ruleIndex) };
      unique.set(normalized.chapterId + ":" + normalized.ruleIndex, normalized);
    });
    return Array.from(unique.values());
  }

  function uniquePush(items, item, key) {
    const value = key(item);
    if (!items.some((existing) => key(existing) === value)) items.push(item);
  }

  function mergeMeaning(targetMeanings, incoming) {
    const meaning = clone(incoming);
    const key = norm(meaning.de) + "|" + norm(meaning.ar);
    const existing = targetMeanings.find((item) => norm(item.de) + "|" + norm(item.ar) === key);
    if (!existing) { targetMeanings.push(meaning); return; }
    const examples = [];
    const collect = (item) => {
      if (item.exampleDe || item.exampleAr) examples.push({ de: clean(item.exampleDe), ar: clean(item.exampleAr) });
      if (item.example && (item.example.de || item.example.ar)) examples.push({ de: clean(item.example.de), ar: clean(item.example.ar) });
      (Array.isArray(item.examples) ? item.examples : []).forEach((example) => examples.push({ de: clean(example.de), ar: clean(example.ar) }));
    };
    collect(existing);
    collect(meaning);
    const merged = [];
    examples.forEach((example) => {
      if (!example.de && !example.ar) return;
      uniquePush(merged, example, (item) => norm(item.de) + "|" + norm(item.ar));
    });
    delete existing.exampleDe;
    delete existing.exampleAr;
    delete existing.example;
    if (merged.length) existing.examples = merged;
  }

  function mergeData(id, data) {
    const chapter = ensureChapter(id);
    (data.words || []).forEach((incoming) => {
      const word = clean(incoming.word);
      if (!word) return;
      let entry = chapter.words.find((item) => norm(item.word) === norm(word));
      if (!entry) {
        entry = { word, meanings: [], examples: [], chapterIds: [], isGeneral: false };
        chapter.words.push(entry);
      }
      const links = Array.isArray(incoming.chapterIds) ? incoming.chapterIds : (id === "general" ? [] : [id]);
      entry.chapterIds = Array.from(new Set([...(entry.chapterIds || []), ...links]));
      entry.ruleLinks = mergeRuleLinks(entry.ruleLinks, incoming.ruleLinks);
      entry.isGeneral = !!(entry.isGeneral || incoming.isGeneral || id === "general");
      if (incoming.partOfSpeech && !entry.partOfSpeech) entry.partOfSpeech = clean(incoming.partOfSpeech);
      if (incoming.notes && !entry.notes) entry.notes = clean(incoming.notes);
      if (!Array.isArray(entry.meanings)) entry.meanings = [];
      if (!Array.isArray(entry.examples)) entry.examples = [];
      (incoming.meanings || []).forEach((meaning) => {
        const de = clean(meaning.de), ar = clean(meaning.ar);
        if (de && ar) mergeMeaning(entry.meanings, meaning);
      });
      (incoming.examples || []).forEach((example) => {
        const de = clean(example.de), ar = clean(example.ar);
        if (de) uniquePush(entry.examples, { de, ar }, (item) => norm(item.de) + "|" + norm(item.ar));
      });
      if (Array.isArray(incoming.similarWords)) {
        entry.similarWords = Array.from(new Set([...(entry.similarWords || []), ...incoming.similarWords.map(clean).filter(Boolean)]));
      }
    });
    (data.synonymGroups || []).forEach((group) => {
      const words = (group.words || []).map(clean).filter(Boolean), meaning = clean(group.meaning), ar = clean(group.ar);
      if (words.length < 2 || !meaning || !ar) return;
      uniquePush(chapter.synonymGroups, clone(group), (item) => (item.words || []).map(norm).sort().join("|") + "|" + norm(item.meaning) + "|" + norm(item.ar));
    });
  }

  function parseText(raw) {
    const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const dictionary = { words: [], synonymGroups: [] };
    let chapterId = "", current = null;
    const pair = (value) => { const index = value.indexOf("|"); return index < 0 ? [value.trim(), ""] : [value.slice(0, index).trim(), value.slice(index + 1).trim()]; };
    lines.forEach((line) => {
      const index = line.indexOf(":");
      if (index < 0) return;
      const key = line.slice(0, index).trim().toUpperCase(), value = line.slice(index + 1).trim();
      if (key === "CHAPTER") { chapterId = value.toLowerCase(); return; }
      if (key === "WORD") { current = { word: value, meanings: [], examples: [] }; dictionary.words.push(current); return; }
      if (key === "SYNONYM") { const parts = value.split("|").map((item) => item.trim()); dictionary.synonymGroups.push({ words: (parts[0] || "").split(",").map((item) => item.trim()).filter(Boolean), meaning: parts[1] || "", ar: parts[2] || "" }); current = null; return; }
      if (key === "POS" && current) current.partOfSpeech = value;
      if (key === "MEANING" && current) { const [de, ar] = pair(value); current.meanings.push({ de, ar }); }
      if (key === "EXAMPLE" && current) { const [de, ar] = pair(value); current.examples.push({ de, ar }); }
    });
    return { chapterId, dictionary };
  }

  function parse(raw, fallback, options) {
    const input = clean(raw).replace(/^\x60{3}(?:json|txt|text)?\s*/i, "").replace(/\s*\x60{3}$/, "").trim();
    if (!input) throw Error("أدخل بيانات القاموس أولاً.");
    let payload = input[0] === "{" || input[0] === "[" ? JSON.parse(input) : parseText(input);
    if (Array.isArray(payload)) payload = { dictionary: { words: payload } };
    const dictionary = payload.dictionary || payload;
    const chapterId = clean(payload.chapterId || payload.chapter || fallback).toLowerCase();
    const requestedIds = options && Array.isArray(options.chapterIds) ? options.chapterIds : (Array.isArray(payload.chapterIds) ? payload.chapterIds : (chapterId ? [chapterId] : []));
    const chapterIds = Array.from(new Set(requestedIds.map((id) => clean(id).toLowerCase()).filter(Boolean)));
    const isGeneral = options && typeof options.isGeneral === "boolean" ? options.isGeneral : !!payload.isGeneral;
    if (!chapterIds.length && !isGeneral) throw Error("اختر درسًا واحدًا على الأقل أو فعّل إضافة الكلمات للقسم العام.");
    if (!Array.isArray(dictionary.words) && !Array.isArray(dictionary.synonymGroups)) throw Error("الملف لازم يحتوي dictionary.words أو dictionary.synonymGroups.");
    const words = Array.isArray(dictionary.words) ? dictionary.words : [];
    const synonymGroups = Array.isArray(dictionary.synonymGroups) ? dictionary.synonymGroups : [];
    words.forEach((word, index) => {
      if (!clean(word.word)) throw Error("الكلمة رقم " + (index + 1) + " بدون word.");
      if (!Array.isArray(word.meanings) || !word.meanings.length) throw Error("الكلمة " + word.word + " لازم تحتوي معنى واحد على الأقل.");
      word.meanings.forEach((meaning) => { if (!clean(meaning.de) || !clean(meaning.ar)) throw Error("كل معنى يحتاج de و ar: " + word.word); });
      (word.examples || []).forEach((example) => { if (!clean(example.de)) throw Error("كل مثال يحتاج نصًا ألمانيًا: " + word.word); });
    });
    synonymGroups.forEach((group) => { if (!Array.isArray(group.words) || group.words.length < 2 || !clean(group.meaning) || !clean(group.ar)) throw Error("كل synonymGroup يحتاج كلمتين ومعنى ألماني وعربي."); });
    const ruleLinks = mergeRuleLinks([], options && Array.isArray(options.ruleLinks) ? options.ruleLinks : payload.ruleLinks);
    const linkedWords = words.map((word) => ({ ...word, ruleLinks: mergeRuleLinks(word.ruleLinks, ruleLinks) }));
    return { chapterId: chapterIds[0] || "general", chapterIds, isGeneral, ruleLinks, dictionary: { words: linkedWords, synonymGroups } };
  }

  function mergeStored(target, data, chapterIds, isGeneral) {
    const incoming = {
      words: (data.words || []).map((word) => ({ ...clone(word), chapterIds, isGeneral, ruleLinks: mergeRuleLinks([], word.ruleLinks) })),
      synonymGroups: clone(data.synonymGroups || [])
    };
    const temp = { words: target.words || [], synonymGroups: target.synonymGroups || [] };
    incoming.words.forEach((word) => {
      let entry = temp.words.find((item) => norm(item.word) === norm(word.word));
      if (!entry) { entry = { word: word.word, meanings: [], examples: [], chapterIds: [], isGeneral: false }; temp.words.push(entry); }
      entry.chapterIds = Array.from(new Set([...(entry.chapterIds || []), ...chapterIds]));
      entry.ruleLinks = mergeRuleLinks(entry.ruleLinks, word.ruleLinks);
      entry.isGeneral = !!(entry.isGeneral || isGeneral);
      if (word.partOfSpeech && !entry.partOfSpeech) entry.partOfSpeech = word.partOfSpeech;
      if (word.notes && !entry.notes) entry.notes = word.notes;
      if (!Array.isArray(entry.meanings)) entry.meanings = [];
      if (!Array.isArray(entry.examples)) entry.examples = [];
      (word.meanings || []).forEach((meaning) => mergeMeaning(entry.meanings, meaning));
      (word.examples || []).forEach((example) => { if (clean(example.de)) uniquePush(entry.examples, clone(example), (item) => norm(item.de) + "|" + norm(item.ar)); });
      if (Array.isArray(word.similarWords)) entry.similarWords = Array.from(new Set([...(entry.similarWords || []), ...word.similarWords]));
    });
    incoming.synonymGroups.forEach((group) => uniquePush(temp.synonymGroups, clone(group), (item) => (item.words || []).map(norm).sort().join("|") + "|" + norm(item.meaning) + "|" + norm(item.ar)));
    return temp;
  }

  function createWordMeta() {
    return { chapterIds: [], ruleLinks: [], isGeneral: false, meanings: [], examples: [], similarWords: [], partOfSpeech: "", notes: "" };
  }

  function collectWordMeta(meta, entry, bucketId) {
    const links = Array.isArray(entry.chapterIds) ? entry.chapterIds : (bucketId && bucketId !== "general" ? [bucketId] : []);
    meta.chapterIds = Array.from(new Set([...meta.chapterIds, ...links]));
    meta.ruleLinks = mergeRuleLinks(meta.ruleLinks, entry.ruleLinks);
    meta.isGeneral = !!(meta.isGeneral || entry.isGeneral || bucketId === "general");
    if (!meta.partOfSpeech && entry.partOfSpeech) meta.partOfSpeech = clean(entry.partOfSpeech);
    if (!meta.notes && entry.notes) meta.notes = clean(entry.notes);
    (entry.meanings || []).forEach((meaning) => mergeMeaning(meta.meanings, meaning));
    (entry.examples || []).forEach((example) => {
      if (clean(example.de)) uniquePush(meta.examples, clone(example), (item) => norm(item.de) + "|" + norm(item.ar));
    });
    meta.similarWords = Array.from(new Set([...meta.similarWords, ...(entry.similarWords || []).map(clean).filter(Boolean)]));
  }

  function applyWordMeta(entry, meta) {
    entry.chapterIds = [...meta.chapterIds];
    entry.ruleLinks = mergeRuleLinks(entry.ruleLinks, meta.ruleLinks);
    entry.isGeneral = meta.isGeneral;
    entry.meanings = clone(meta.meanings);
    entry.examples = clone(meta.examples);
    entry.similarWords = [...meta.similarWords];
    if (meta.partOfSpeech) entry.partOfSpeech = meta.partOfSpeech;
    if (meta.notes) entry.notes = meta.notes;
  }

  function syncStoredWordLinks(target, words, chapterIds, isGeneral) {
    const keys = new Set((words || []).map((word) => norm(word.word)).filter(Boolean));
    const linksByWord = new Map();
    Object.keys(target).forEach((bucket) => {
      const data = target[bucket];
      (data && data.words || []).forEach((entry) => {
        const key = norm(entry.word);
        if (!keys.has(key)) return;
        const meta = linksByWord.get(key) || createWordMeta();
        collectWordMeta(meta, entry, bucket);
        linksByWord.set(key, meta);
      });
    });
    (words || []).forEach((word) => {
      const key = norm(word.word);
      const meta = linksByWord.get(key) || createWordMeta();
      collectWordMeta(meta, word, "");
      meta.chapterIds = Array.from(new Set([...meta.chapterIds, ...chapterIds]));
      meta.isGeneral = !!(meta.isGeneral || isGeneral);
      linksByWord.set(key, meta);
    });
    Object.keys(target).forEach((bucket) => {
      const data = target[bucket];
      (data && data.words || []).forEach((entry) => {
        const meta = linksByWord.get(norm(entry.word));
        if (meta) applyWordMeta(entry, meta);
      });
    });
  }

  function syncVisibleWordLinks() {
    const chapters = window.SPEKTRUM_DICTIONARY.chapters || [];
    const linksByWord = new Map();
    chapters.forEach((chapter) => (chapter.words || []).forEach((entry) => {
      const key = norm(entry.word);
      if (!key) return;
      const meta = linksByWord.get(key) || createWordMeta();
      collectWordMeta(meta, entry, chapter.id);
      linksByWord.set(key, meta);
    }));
    chapters.forEach((chapter) => (chapter.words || []).forEach((entry) => {
      const meta = linksByWord.get(norm(entry.word));
      if (meta) applyWordMeta(entry, meta);
    }));
  }

  function save(parsed) {
    const ids = Array.from(new Set([...parsed.chapterIds, ...(parsed.isGeneral ? ["general"] : [])]));
    if (!ids.length) ids.push("general");
    const next = { ...store };
    ids.forEach((id) => {
      const staged = next[id] ? clone(next[id]) : { words: [], synonymGroups: [] };
      next[id] = mergeStored(staged, parsed.dictionary, parsed.chapterIds, parsed.isGeneral);
    });
    syncStoredWordLinks(next, parsed.dictionary.words, parsed.chapterIds, parsed.isGeneral);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); }
    catch (_) { throw Error("مساحة التخزين المحلية ممتلئة أو غير متاحة؛ لم يتم الحفظ."); }
    Object.keys(store).forEach((key) => delete store[key]);
    Object.assign(store, next);
    Object.keys(next).forEach((id) => mergeData(id, next[id]));
    syncVisibleWordLinks();
  }

  function importText(raw, fallback, options) {
    const parsed = parse(raw, fallback, options);
    save(parsed);
    return { chapterId: parsed.chapterId, chapterIds: parsed.chapterIds, isGeneral: parsed.isGeneral, words: parsed.dictionary.words.length, synonymGroups: parsed.dictionary.synonymGroups.length };
  }

  function importLesson(id, dictionary) {
    if (!dictionary || (!Array.isArray(dictionary.words) && !Array.isArray(dictionary.synonymGroups))) return 0;
    const parsed = parse(JSON.stringify({ chapterId: id, dictionary }), id);
    save(parsed);
    return parsed.dictionary.words.length + parsed.dictionary.synonymGroups.length;
  }

  function removeChapter(id) {
    Object.keys(store).forEach((bucket) => {
      const data = store[bucket];
      if (!data || !Array.isArray(data.words)) return;
      data.words = data.words.filter((word) => {
        word.chapterIds = (word.chapterIds || [bucket]).filter((chapterId) => chapterId !== id);
        word.ruleLinks = (word.ruleLinks || []).filter((link) => link.chapterId !== id);
        return word.chapterIds.length > 0 || !!word.isGeneral;
      });
    });
    const removedChapterData = store[id];
    const orphanedGeneralWords = removedChapterData && Array.isArray(removedChapterData.words)
      ? removedChapterData.words.filter((word) => word.isGeneral && !(word.chapterIds || []).length)
      : [];
    if (orphanedGeneralWords.length) {
      const generalTarget = store.general ? clone(store.general) : { words: [], synonymGroups: [] };
      store.general = mergeStored(generalTarget, { words: orphanedGeneralWords, synonymGroups: [] }, [], true);
    }
    delete store[id];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      deletedChapters.add(id);
      localStorage.setItem(DELETED_KEY, JSON.stringify(Array.from(deletedChapters)));
    } catch (_) {}
    if (store.general) mergeData("general", store.general);
    (window.SPEKTRUM_DICTIONARY.chapters || []).forEach((chapter) => {
      if (chapter.id === id || !Array.isArray(chapter.words)) return;
      chapter.words = chapter.words.filter((word) => {
        if (!Array.isArray(word.chapterIds)) return true;
        word.chapterIds = word.chapterIds.filter((chapterId) => chapterId !== id);
        word.ruleLinks = (word.ruleLinks || []).filter((link) => link.chapterId !== id);
        return word.chapterIds.length > 0 || !!word.isGeneral;
      });
    });
    const chapter = (window.SPEKTRUM_DICTIONARY.chapters || []).find((item) => item.id === id);
    if (chapter) window.SPEKTRUM_DICTIONARY.chapters = window.SPEKTRUM_DICTIONARY.chapters.filter((item) => item.id !== id);
    syncVisibleWordLinks();
  }

  function insertRules(chapterId, startIndex, count) {
    if (!Number.isInteger(startIndex) || !Number.isInteger(count) || count < 1) return;
    const updateWord = (word) => {
      word.ruleLinks = (word.ruleLinks || []).map((link) =>
        link.chapterId === chapterId && Number(link.ruleIndex) >= startIndex
          ? { ...link, ruleIndex: Number(link.ruleIndex) + count }
          : link
      );
    };
    Object.keys(store).forEach((bucket) => (store[bucket].words || []).forEach(updateWord));
    (window.SPEKTRUM_DICTIONARY.chapters || []).forEach((chapter) => (chapter.words || []).forEach(updateWord));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
    syncVisibleWordLinks();
  }

  function removeRule(chapterId, ruleIndex) {
    const updateWord = (word) => {
      word.ruleLinks = (word.ruleLinks || []).reduce((result, link) => {
        if (link.chapterId !== chapterId) result.push(link);
        else if (Number(link.ruleIndex) < ruleIndex) result.push(link);
        else if (Number(link.ruleIndex) > ruleIndex) result.push({ ...link, ruleIndex: Number(link.ruleIndex) - 1 });
        return result;
      }, []);
    };
    Object.keys(store).forEach((bucket) => (store[bucket].words || []).forEach(updateWord));
    (window.SPEKTRUM_DICTIONARY.chapters || []).forEach((chapter) => (chapter.words || []).forEach(updateWord));
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
    syncVisibleWordLinks();
  }

  window.SPEKTRUM_DICTIONARY.chapters = (window.SPEKTRUM_DICTIONARY.chapters || []).filter((chapter) => !deletedChapters.has(chapter.id));
  Object.keys(store).forEach((id) => mergeData(id, store[id] || {}));
  syncVisibleWordLinks();
  function mergeRemoteData(remoteData) {
    if (!remoteData || typeof remoteData !== "object" || Array.isArray(remoteData)) return;
    Object.keys(remoteData).forEach((bucket) => {
      if (deletedChapters.has(bucket)) return;
      const incoming = remoteData[bucket];
      if (!incoming || typeof incoming !== "object") return;
      let target = store[bucket] ? clone(store[bucket]) : { words: [], synonymGroups: [] };
      (incoming.words || []).forEach((word) => {
        const links = (Array.isArray(word.chapterIds) ? word.chapterIds : (bucket === "general" ? [] : [bucket]))
          .filter((id) => !deletedChapters.has(id));
        const general = !!word.isGeneral || bucket === "general";
        target = mergeStored(target, { words: [word] }, links, general);
      });
      const latest = target;
      (incoming.synonymGroups || []).forEach((group) => {
        uniquePush(latest.synonymGroups || (latest.synonymGroups = []), clone(group),
          (item) => (item.words || []).map(norm).sort().join("|") + "|" + norm(item.meaning) + "|" + norm(item.ar));
      });
      store[bucket] = latest;
    });
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
    Object.keys(store).forEach((id) => mergeData(id, store[id] || {}));
    syncVisibleWordLinks();
  }

  function getExportData() {
    return clone(store);
  }

  window.SPEKTRUM_DICTIONARY_MANAGER = { parse, importText, importLesson, removeChapter, insertRules, removeRule, mergeRemoteData, getExportData };
})();