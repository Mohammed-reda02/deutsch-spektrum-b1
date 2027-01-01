// Run: node scripts/check-lesetexte-md.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../assets/lesetexte.js", import.meta.url), "utf8");
const pick = (re) => src.match(re)[0];
const render = new Function(pick(/const esc=.*;/) + pick(/function renderMarkdown[\s\S]*?\n  }/) + "return renderMarkdown;")();
const html = render("**der Anfang** — البداية\n*Beispiel:* Er <img src=x onerror=1>\n- eins\n\n##### Titel\n| a | b |\n|---|---|");
assert.match(html, /<b>der Anfang<\/b> — البداية/);
assert.match(html, /<em>Beispiel:<\/em> Er &lt;img/);
assert.ok(!html.includes("<img"));
assert.match(html, /<ul[^>]*><li dir="auto">eins<\/li><\/ul>/);
assert.match(html, /<h4[^>]*>Titel<\/h4>/);
assert.equal(html.match(/<tr/g).length, 1);
console.log("ok");
