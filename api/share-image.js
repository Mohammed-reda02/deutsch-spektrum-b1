import React from "react";
import { ImageResponse } from "@vercel/og";

let fontPromise;
async function loadFonts() {
  if (!fontPromise) fontPromise = (async () => {
    const css = await fetch("https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;800&family=Inter:wght@400;600;700;800&display=swap", {
      headers: { "User-Agent": "Mozilla/5.0" }
    }).then((r) => { if (!r.ok) throw new Error("Font service unavailable"); return r.text(); });
    const faces = [...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map((m) => m[1]);
    const findFace = (family, range) => faces.find((face) => face.includes("font-family: '" + family + "'") && (!range || face.includes(range)));
    const fontUrl = (face) => face?.match(/src:\s*url\((https:[^)]+)\)/)?.[1];
    const cairoFace = findFace("Cairo", "U+0600");
    const interFace = findFace("Inter", "U+0000");
    const [cairoUrl, interUrl] = [fontUrl(cairoFace), fontUrl(interFace)];
    if (!cairoUrl || !interUrl) throw new Error("Required fonts could not be resolved");
    const [cairo, inter] = await Promise.all([cairoUrl, interUrl].map((url) => fetch(url).then((r) => { if (!r.ok) throw new Error("Font download failed"); return r.arrayBuffer(); })));
    return [{ name: "Cairo", data: cairo, weight: 400, style: "normal" }, { name: "Inter", data: inter, weight: 400, style: "normal" }];
  })();
  return fontPromise;
}

function textDirection(value) {
  return /[\u0600-\u06FF]/.test(value) ? "rtl" : "ltr";
}

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const origin = req.headers.origin;
  if (origin) { try { if (new URL(origin).host !== req.headers.host) return res.status(403).json({ error: "Cross-origin requests are not allowed" }); } catch (_) { return res.status(403).json({ error: "Invalid origin" }); } }
  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};
    const items = Array.isArray(body.items) ? body.items : [];
    if (!items.length) return res.status(400).json({ error: "No content selected" });
    if (items.length > 4) return res.status(413).json({ error: "Select up to four items per image" });
    const safeItems = items.map((item) => ({
      type: item.type === "shortcut" ? "Shortcut" : "Wörterbuch",
      text: String(item.text || "").replace(/<[^>]*>/g, "").trim().slice(0, 9000)
    })).filter((item) => item.text);
    if (!safeItems.length) return res.status(400).json({ error: "Empty content" });
    const totalChars = safeItems.reduce((sum, item) => sum + item.text.length, 0);
    if (totalChars > 7000) return res.status(413).json({ error: "Selected content is too long for one image" });
    const fonts = await loadFonts();
    const height = Math.min(5600, Math.max(900, 330 + safeItems.reduce((sum, item) => sum + 170 + Math.ceil(item.text.length / 62) * 34, 0)));
    const h = React.createElement;
    const cards = safeItems.map((item, index) => h("div", {
      key: index,
      style: { display: "flex", flexDirection: "column", gap: 16, padding: "28px 30px", borderRadius: 24, background: "#ffffff", border: "1px solid #dbe4f0", marginBottom: 18 }
    },
      h("div", { style: { display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between" } },
        h("div", { style: { color: "#174a83", fontSize: 20, fontWeight: 800 } }, item.type),
        h("div", { style: { color: "#64748b", fontSize: 16 } }, String(index + 1).padStart(2, "0"))
      ),
      h("div", { style: { display: "flex", flexDirection: "column", gap: 8, color: "#172b45", fontSize: 25, lineHeight: 1.55, whiteSpace: "pre-wrap" } }, ...item.text.split("\n").map((line, lineIndex) => { const direction = textDirection(line); return h("div", { key: lineIndex, style: { direction, textAlign: direction === "rtl" ? "right" : "left", fontFamily: direction === "rtl" ? "Cairo" : "Inter" } }, line || " "); }))
    ));
    const element = h("div", { style: { display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "38px 42px", background: "#eef4fb", color: "#172b45", fontFamily: "Inter" } },
      h("div", { style: { display: "flex", flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 24, paddingBottom: 18, borderBottom: "3px solid #174a83" } },
        h("div", { style: { width: 64, height: 64, borderRadius: 18, background: "#174a83", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20, fontWeight: 800 } }, "B1+"),
        h("div", { style: { display: "flex", flexDirection: "column", gap: 3 } },
          h("div", { style: { fontSize: 27, fontWeight: 800, color: "#174a83" } }, "SPEKTRUM DEUTSCH"),
          h("div", { style: { fontSize: 15, color: "#64748b" } }, "Deutsch lernen • Schritt für Schritt")
        )
      ),
      ...cards,
      h("div", { style: { display: "flex", justifyContent: "center", marginTop: "auto", paddingTop: 20, fontSize: 15, color: "#64748b" } }, "SPEKTRUM DEUTSCH B1+")
    );
    const image = new ImageResponse(element, { width: 1080, height, fonts });
    const bytes = Buffer.from(await image.arrayBuffer());
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Content-Disposition", 'inline; filename="spektrum-deutsch-share.png"');
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(bytes);
  } catch (error) {
    console.error("share-image generation error:", error);
    return res.status(500).json({ error: "Image generation failed" });
  }
}