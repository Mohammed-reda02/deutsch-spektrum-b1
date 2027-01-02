// Every B1 chapter topic must open a catalog topic that has a text.
import assert from "node:assert";
import { readFileSync } from "node:fs";
const read = (name) => JSON.parse(readFileSync("data/lesetexte/" + name, "utf8"));
const subs = read("themenkatalog.json").mainTopics.flatMap((main) => main.subtopics);
const withText = new Set(read("index.json").topics.filter((t) => t.texts?.length || t.textCount).map((t) => t.titleDe));
for (const chapter of read("b1-inhaltsverzeichnis.json").chapters) {
  for (const item of chapter.sections.flatMap((section) => section.items)) {
    const number = chapter.links?.[item];
    const sub = subs.find((s) => (number ? s.number === number : s.titleDe === item));
    assert.ok(sub && sub.titleDe === item && withText.has(item), "no text for: " + item);
  }
}
console.log("ok");
