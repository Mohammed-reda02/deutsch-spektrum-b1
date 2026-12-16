(() => {
  "use strict";
  const ROOT = "/api/share-image";
  const CARD_SELECTOR = ".shortcut-card, .dictionary-word-card";
  const selected = new Set();
  let toolbar = null;

  const cleanText = (card) => {
    const clone = card.cloneNode(true);
    clone.querySelectorAll(".share-image-controls, .share-image-toolbar, button, input").forEach((node) => node.remove());
    return (clone.innerText || clone.textContent || "").replace(/\\n{3,}/g, "\\n\\n").trim().slice(0, 9000);
  };

  function ensureToolbar() {
    const viewport = document.getElementById("contentViewport");
    if (!viewport) return;
    const cards = viewport.querySelectorAll(CARD_SELECTOR);
    if (!cards.length) { toolbar?.remove(); toolbar = null; selected.clear(); return; }
    if (toolbar && toolbar.isConnected && toolbar.parentElement === viewport) return;
    toolbar?.remove();
    toolbar = document.createElement("div");
    toolbar.className = "share-image-toolbar";
    toolbar.innerHTML = '<span class="share-image-selection-count" aria-live="polite">0 محدد</span><button type="button" class="share-image-batch" disabled>مشاركة المحدد كصورة</button>';
    viewport.insertBefore(toolbar, viewport.firstChild);
    toolbar.querySelector(".share-image-batch").addEventListener("click", () => shareCards([...selected]));
    updateToolbar();
  }

  function updateToolbar() {
    if (!toolbar) return;
    for (const card of [...selected]) if (!card.isConnected) selected.delete(card);
    const count = selected.size;
    const countLabel = toolbar.querySelector(".share-image-selection-count");
    const batchButton = toolbar.querySelector(".share-image-batch");
    const nextLabel = count + " محدد";
    const nextDisabled = count === 0;
    // Avoid creating a new childList mutation when the displayed state is unchanged.
    // This prevents the MutationObserver from repeatedly triggering itself.
    if (countLabel.textContent !== nextLabel) countLabel.textContent = nextLabel;
    if (batchButton.disabled !== nextDisabled) batchButton.disabled = nextDisabled;
  }

  function enhanceCard(card) {
    if (card.querySelector(":scope > .share-image-controls")) return;
    const controls = document.createElement("div");
    controls.className = "share-image-controls no-print";
    const label = document.createElement("label");
    label.className = "share-image-check-label";
    const check = document.createElement("input");
    check.type = "checkbox";
    check.className = "share-image-select";
    check.setAttribute("aria-label", "تحديد للمشاركة كصورة");
    check.addEventListener("change", () => {
      if (check.checked) selected.add(card); else selected.delete(card);
      updateToolbar();
    });
    const labelText = document.createElement("span");
    labelText.textContent = "تحديد";
    label.append(check, labelText);
    const share = document.createElement("button");
    share.type = "button";
    share.className = "share-image-single";
    share.innerHTML = '<i class="fa-solid fa-share-nodes" aria-hidden="true"></i><span>مشاركة كصورة</span>';
    share.addEventListener("click", () => shareCards([card]));
    controls.append(label, share);
    card.appendChild(controls);
  }

  async function shareCards(cards) {
    const items = cards.filter((card) => card?.isConnected).map((card) => ({
      type: card.classList.contains("shortcut-card") ? "shortcut" : "word",
      text: cleanText(card)
    })).filter((item) => item.text);
    if (!items.length) return;
    const buttons = [...document.querySelectorAll(".share-image-single,.share-image-batch")];
    buttons.forEach((button) => { button.disabled = true; button.dataset.oldHtml = button.innerHTML; button.innerText = "جارٍ تجهيز الصورة…"; });
    try {
      const response = await fetch(ROOT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items })
      });
      if (!response.ok) {
        const message = await response.text().catch(() => "");
        throw new Error(response.status === 413 ? "قلّل عدد العناصر أو حجم النصوص المحددة، ثم حاول مرة أخرى." : (message || "تعذر إنشاء الصورة"));
      }
      const blob = await response.blob();
      const file = new File([blob], "spektrum-deutsch-share.png", { type: "image/png" });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: "SPEKTRUM DEUTSCH" });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
      cards.forEach((card) => {
        selected.delete(card);
        const check = card.querySelector(".share-image-select");
        if (check) check.checked = false;
      });
      updateToolbar();
    } catch (error) {
      console.error("Image sharing failed:", error);
      alert(error.message || "تعذر تجهيز الصورة الآن. حاول مرة أخرى بعد قليل.");
    } finally {
      buttons.forEach((button) => { button.disabled = false; if (button.dataset.oldHtml) { button.innerHTML = button.dataset.oldHtml; delete button.dataset.oldHtml; } });
    }
  }

  function scan() {
    const viewport = document.getElementById("contentViewport");
    if (!viewport) return;
    ensureToolbar();
    viewport.querySelectorAll(CARD_SELECTOR).forEach(enhanceCard);
    updateToolbar();
  }

  function start() {
    scan();
    const viewport = document.getElementById("contentViewport");
    if (viewport) new MutationObserver(() => scan()).observe(viewport, { childList: true, subtree: true });
    document.addEventListener("click", (event) => {
      if (event.target.closest(".share-image-controls,.share-image-toolbar")) event.stopPropagation();
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();