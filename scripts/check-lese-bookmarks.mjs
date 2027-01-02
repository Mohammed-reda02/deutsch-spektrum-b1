// A removed bookmark must stay removed after merging with an older copy.
import assert from "node:assert";
import { readFileSync } from "node:fs";
const src = readFileSync("assets/firebase-init.js", "utf8");
const block = src.slice(src.indexOf("const leseA = "), src.indexOf("const leseAttempts"));
const merge = new Function("a", "b", "arr", "time", block + "return [leseBookmarks.length, leseSentenceBookmarks.length];");
const run = (left, right) => merge({ lesetexteState: left }, { lesetexteState: right }, (x) => Array.isArray(x) ? x : [], (x) => Number(x) || 0);
const old = { bookmarks: [{ key: "t:1" }], sentenceBookmarks: [{ blockId: "b" }] };
const removed = { bookmarks: [], sentenceBookmarks: [], bookmarksUpdatedAt: 2 };
assert.deepEqual(run(removed, old), [0, 0]);
assert.deepEqual(run({ ...old, bookmarksUpdatedAt: 1 }, removed), [0, 0]);
assert.deepEqual(run(old, {}), [1, 1]);
console.log("ok");
