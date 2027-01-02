// Run: node scripts/check-lesetexte-md.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../assets/lesetexte.js", import.meta.url), "utf8");
const pick = (re) => src.match(re)[0];
const render = new Function("const showAll=false;" + pick(/const esc=.*;/) + pick(/function dirOf.*/) + pick(/function renderMarkdown[\s\S]*?\n  }/) + "return renderMarkdown;")();
const html = render("**der Anfang** — البداية\n*Beispiel:* Er <img src=x onerror=1>\n- eins\n\n##### Titel\n| a | b |\n|---|---|");
assert.match(html, /<b class="lese-hl hl-0" dir="auto">der Anfang<\/b><span data-lese-trans="all" class="hidden"> — البداية<\/span>/);
assert.match(html, /<em class="lese-hl hl-1" dir="auto">Beispiel:<\/em> Er &lt;img/);
assert.ok(!html.includes("<img"));
assert.match(html, /<ul[^>]*><li dir="ltr">eins<\/li><\/ul>/);
assert.match(html, /<h4[^>]*>Titel<\/h4>/);
assert.equal(html.match(/<tr/g).length, 1);
assert.match(render("*als* تفتح حكاية حاجة حصلت"), /^<p dir="rtl">/);
assert.match(render("**üben** — يتدرّب على"), /^<p dir="ltr">/);
assert.match(render("| Deutsch | عربي |\n|---|---|\n| Hallo | أهلا |"), /<td dir="rtl"><span data-lese-trans="all" class="hidden">أهلا<\/span>/);
console.log("ok");
