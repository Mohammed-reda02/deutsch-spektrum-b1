// Every B1 chapter alias must point at a topic that exists in the general catalog.
import assert from "node:assert";
import { readFileSync } from "node:fs";
const src = readFileSync("assets/lesetexte.js", "utf8");
const aliases = new Function("return " + src.match(/BOOK_ITEM_ALIASES=(\{[\s\S]*?\});/)[1])();
const catalog = JSON.parse(readFileSync("data/lesetexte/themenkatalog.json", "utf8"));
const titles = new Set(catalog.mainTopics.flatMap((main) => main.subtopics.map((sub) => sub.titleDe)));
for (const target of Object.values(aliases)) assert.ok(titles.has(target), "missing topic: " + target);
console.log("ok");
