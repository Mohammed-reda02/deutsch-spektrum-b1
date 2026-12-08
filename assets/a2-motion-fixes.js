/* SPEKTRUM DEUTSCH A2+ — focused motion fixes */
(function () {
  "use strict";

  function installCircularThemeReveal() {
    const original = window.toggleDarkMode;
    if (typeof original !== "function" || original.__a2CircularReveal) return;

    const wrapped = function () {
      const root = document.documentElement;
      const button =
        document.querySelector('header.no-print button[onclick="toggleDarkMode()"]') ||
        (document.activeElement && document.activeElement.closest
          ? document.activeElement.closest("button")
          : null);
      const rect = button ? button.getBoundingClientRect() : null;
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;
      const radius = Math.ceil(Math.max(
        Math.hypot(x, y),
        Math.hypot(window.innerWidth - x, y),
        Math.hypot(x, window.innerHeight - y),
        Math.hypot(window.innerWidth - x, window.innerHeight - y)
      )) + 2;

      root.style.setProperty("--a2-theme-x", x + "px");
      root.style.setProperty("--a2-theme-y", y + "px");
      root.style.setProperty("--a2-theme-radius", radius + "px");

      const reduced = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (typeof document.startViewTransition === "function" && !reduced) {
        root.classList.add("sp-theme-changing");
        try {
          const transition = document.startViewTransition(() => {
            original();
            if (typeof window.updateThemeIcons === "function") window.updateThemeIcons();
          });
          transition.finished.then(
            () => root.classList.remove("sp-theme-changing"),
            () => root.classList.remove("sp-theme-changing")
          );
          return;
        } catch (error) {
          root.classList.remove("sp-theme-changing");
        }
      }

      original();
      if (typeof window.updateThemeIcons === "function") window.updateThemeIcons();
    };

    wrapped.__a2CircularReveal = true;
    // Prevent the older redesign layer from wrapping this handler again.
    wrapped.__spektrumTransition = true;
    window.toggleDarkMode = wrapped;
  }

  // Install immediately, before the legacy redesign layer's DOMContentLoaded
  // hook, so it cannot add a second nested View Transition around this one.
  installCircularThemeReveal();
})();
