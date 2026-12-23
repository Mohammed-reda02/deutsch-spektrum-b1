(function () {
  "use strict";

  function init() {
  const $ = (id) => document.getElementById(id);
  const mobileQuery = window.matchMedia("(max-width: 767px)");
  const sidebar = $("sidebarNav");
  const nav = $("redesignSidebarNav");
  const search = $("globalSearchContainer");
  const themeButton = document.querySelector('header.no-print button[onclick="toggleDarkMode()"]');

  if (!sidebar || !nav || !search || !themeButton || nav.dataset.studentNavigation === "ready") return;
  nav.dataset.studentNavigation = "ready";

  const legacyMobileHeader = sidebar.querySelector(':scope > div[class~="lg:hidden"]');
  if (legacyMobileHeader) legacyMobileHeader.classList.add("sp-nav-legacy-mobile-header");

  let mobileState = "collapsed";
  let previousMobileState = "collapsed";

  const tools = document.createElement("div");
  tools.className = "sp-nav-tools";
  tools.setAttribute("aria-label", "Suche und Darstellung");

  const themeLabel = document.createElement("span");
  themeLabel.className = "sp-nav-tool-label";
  const darkModeActive = document.documentElement.classList.contains("dark");
  themeLabel.textContent = darkModeActive ? "Light Mode" : "Dark Mode";
  themeButton.className = "sp-nav-theme-toggle";
  themeButton.type = "button";
  themeButton.title = darkModeActive ? "Light Mode aktivieren" : "Dark Mode aktivieren";
  themeButton.setAttribute("aria-label", themeButton.title);
  themeButton.appendChild(themeLabel);

  search.classList.add("sp-nav-search");
  search.setAttribute("aria-label", "Suche");
  tools.append(search);
  nav.insertBefore(tools, nav.firstChild);

  const accountArea = $("sidebarAccountActions");
  const loginButton = $("loginBtn");
  const userBox = $("userBox");
  const accountTools = document.createElement("div");
  accountTools.id = "spNavAccountTools";
  accountTools.className = "sp-nav-account-tools";
  if (accountArea) {
    if (loginButton) accountArea.appendChild(loginButton);
    if (userBox) accountTools.appendChild(userBox);
    accountTools.appendChild(themeButton);
    accountArea.appendChild(accountTools);
  } else {
    tools.appendChild(themeButton);
  }

  const printButton = sidebar.querySelector(".sidebar-pdf-save");
  if (printButton) {
    const printArea = document.createElement("div");
    printArea.className = "sp-nav-print-area sp-nav-footer-area";
    printArea.setAttribute("role", "group");
    printArea.setAttribute("aria-label", "Fortschritt und PDF");
    const printIcon = printButton.querySelector("i") || document.createElement("i");
    printIcon.className = "fa-solid fa-file-pdf";
    const printLabel = document.createElement("span");
    printLabel.textContent = "Als PDF speichern";
    printButton.className = "redesign-nav-btn sp-nav-print-button";
    printButton.type = "button";
    printButton.replaceChildren(printIcon, printLabel);
    const progressButton = nav.querySelector(".redesign-nav-btn i.fa-chart-line")?.closest(".redesign-nav-btn");
    if (progressButton) {
      progressButton.classList.add("sp-nav-footer-button");
      printArea.appendChild(progressButton);
    }
    printArea.appendChild(printButton);
    nav.appendChild(printArea);
  }

  const navHeader = document.createElement("div");
  navHeader.className = "sp-nav-header";
  const stateToggle = document.createElement("button");
  stateToggle.type = "button";
  stateToggle.id = "spNavStateToggle";
  stateToggle.className = "sp-nav-state-toggle";
  stateToggle.setAttribute("aria-label", "Navigation einklappen");
  stateToggle.innerHTML = '<i class="fa-solid fa-angles-left" aria-hidden="true"></i><span>Menü</span>';
  navHeader.appendChild(stateToggle);
  nav.insertBefore(navHeader, tools);

  const launcher = document.createElement("button");
  launcher.type = "button";
  launcher.id = "spNavLauncher";
  launcher.className = "sp-nav-launcher";
  launcher.setAttribute("aria-label", "Navigation öffnen");
  launcher.setAttribute("aria-expanded", "false");
  launcher.innerHTML = '<i class="fa-solid fa-bars" aria-hidden="true"></i>';
  document.body.appendChild(launcher);

  const backdrop = document.createElement("button");
  backdrop.type = "button";
  backdrop.id = "spNavBackdrop";
  backdrop.className = "sp-nav-backdrop";
  backdrop.setAttribute("aria-label", "Navigation schließen");
  document.body.appendChild(backdrop);

  function updateStateControls() {
    const isMobile = mobileQuery.matches;
    const isExpanded = isMobile ? mobileState === "expanded" : !sidebar.classList.contains("sp-nav-rail");
    const icon = stateToggle.querySelector("i");
    if (isMobile) {
      if (mobileState === "expanded") {
        icon.className = "fa-solid fa-angles-left";
        stateToggle.setAttribute("aria-label", "Navigation kompakt anzeigen");
      } else if (mobileState === "compact" && previousMobileState === "expanded") {
        icon.className = "fa-solid fa-xmark";
        stateToggle.setAttribute("aria-label", "Navigation schließen");
      } else {
        icon.className = "fa-solid fa-angles-right";
        stateToggle.setAttribute("aria-label", "Navigation erweitern");
      }
      launcher.setAttribute("aria-expanded", String(mobileState !== "collapsed"));
    } else {
      icon.className = isExpanded ? "fa-solid fa-angles-left" : "fa-solid fa-angles-right";
      stateToggle.setAttribute("aria-label", isExpanded ? "Navigation einklappen" : "Navigation erweitern");
      launcher.setAttribute("aria-expanded", "false");
    }
  }

  function setMobileState(next) {
    mobileState = next;
    document.body.dataset.spMobileNav = next;
    sidebar.classList.toggle("-translate-x-full", next === "collapsed");
    sidebar.classList.toggle("sp-nav-mobile-compact", next === "compact");
    sidebar.classList.toggle("sp-nav-mobile-expanded", next === "expanded");
    backdrop.classList.toggle("is-visible", next !== "collapsed");
    updateStateControls();
  }

  function setDesktopRail(collapsed = false) {
    sidebar.classList.toggle("sp-nav-rail", Boolean(collapsed));
    updateStateControls();
  }

  launcher.addEventListener("click", () => {
    if (!mobileQuery.matches) return;
    previousMobileState = "collapsed";
    setMobileState("compact");
  });

  stateToggle.addEventListener("click", () => {
    if (mobileQuery.matches) {
      if (mobileState === "expanded") {
        previousMobileState = "expanded";
        setMobileState("compact");
      } else if (mobileState === "compact" && previousMobileState === "expanded") {
        setMobileState("collapsed");
      } else if (mobileState === "compact") {
        previousMobileState = "compact";
        setMobileState("expanded");
      }
      return;
    }
    setDesktopRail(!sidebar.classList.contains("sp-nav-rail"));
  });

  backdrop.addEventListener("click", () => {
    if (mobileQuery.matches) setMobileState("collapsed");
  });

  window.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      event.preventDefault();
      if (mobileQuery.matches) {
        if (mobileState === "collapsed") {
          previousMobileState = "collapsed";
          setMobileState("compact");
        } else if (mobileState === "expanded") {
          previousMobileState = "expanded";
          setMobileState("compact");
        } else if (previousMobileState === "expanded") {
          setMobileState("collapsed");
        } else {
          previousMobileState = "compact";
          setMobileState("expanded");
        }
      } else {
        toggleDesktopSidebar();
      }
    }
  });

  // In icon-only mode, the lesson and exam icons open their existing indexes.
  nav.addEventListener("click", (event) => {
    const compact = mobileQuery.matches
      ? mobileState === "compact"
      : sidebar.classList.contains("sp-nav-rail");
    if (!compact) return;
    const mainButton = event.target.closest(".redesign-section-main");
    if (!mainButton) return;
    const arrow = mainButton.parentElement && mainButton.parentElement.querySelector(".redesign-nav-arrow");
    if (!arrow) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    arrow.click();
  }, true);

  // Keep the existing global search implementation; only its location changes.
  search.addEventListener("click", (event) => {
    const compact = mobileQuery.matches
      ? mobileState === "compact"
      : sidebar.classList.contains("sp-nav-rail");
    if (!compact) return;
    if (mobileQuery.matches) setMobileState("expanded");
    else setDesktopRail(false);
    const input = $("globalSearchInput");
    if (input) window.requestAnimationFrame(() => input.focus());
  });

  function fitAccountPopover(popover, anchor) {
    if (!popover || !anchor || popover.classList.contains("hidden")) return;
    const visual = window.visualViewport;
    const leftEdge = (visual ? visual.offsetLeft : 0) + 8;
    const topEdge = (visual ? visual.offsetTop : 0) + 8;
    const viewportWidth = visual ? visual.width : window.innerWidth;
    const viewportHeight = visual ? visual.height : window.innerHeight;
    const width = Math.min(Math.max(popover.scrollWidth, 240), viewportWidth - 16);
    const height = Math.min(popover.scrollHeight, viewportHeight - 16);
    const anchorRect = anchor.getBoundingClientRect();
    const left = Math.max(leftEdge, Math.min(anchorRect.right - width, leftEdge + viewportWidth - width - 8));
    const below = anchorRect.bottom + 8;
    const top = below + height <= topEdge + viewportHeight - 8
      ? below
      : Math.max(topEdge, anchorRect.top - height - 8);
    Object.assign(popover.style, {
      position: "fixed",
      left: left + "px",
      right: "auto",
      top: top + "px",
      bottom: "auto",
      width: width + "px",
      maxWidth: "calc(100vw - 16px)",
      maxHeight: (viewportHeight - 16) + "px",
      overflowX: "hidden",
      overflowY: "auto",
      overscrollBehavior: "contain"
    });
  }

  function positionAccountPopovers() {
    const profileMenu = $("profileDropdownMenu");
    fitAccountPopover(profileMenu, $("userPhotoButton") || $("loginBtn"));
    const adminAnchor = $("adminPageBtn") || $("adminMenuContainer");
    fitAccountPopover($("adminPasscodeBox"), adminAnchor);
    fitAccountPopover($("adminDropdownMenu"), adminAnchor);
  }

  if (accountArea) {
    document.addEventListener("click", (event) => {
      if (event.target.closest("#sidebarAccountActions, #profileDropdownMenu, #adminMenuContainer")) {
        window.requestAnimationFrame(positionAccountPopovers);
      }
    }, true);
    window.addEventListener("resize", positionAccountPopovers);
    window.addEventListener("scroll", positionAccountPopovers, true);
    window.visualViewport?.addEventListener("resize", positionAccountPopovers);
    window.visualViewport?.addEventListener("scroll", positionAccountPopovers);
  }

  function syncViewportMode() {
    if (mobileQuery.matches) {
      sidebar.classList.remove("sp-nav-rail");
      setMobileState("collapsed");
    } else {
      sidebar.classList.remove("-translate-x-full", "sp-nav-mobile-compact", "sp-nav-mobile-expanded");
      sidebar.classList.add("sp-student-nav");
      backdrop.classList.remove("is-visible");
      document.body.removeAttribute("data-sp-mobile-nav");
      setDesktopRail(false);
    }
  }

  function toggleDesktopSidebar() {
    const collapsed = !sidebar.classList.contains("sp-nav-rail");
    setDesktopRail(collapsed);
    const topToggle = document.querySelector('header.no-print button[onclick="toggleSidebar()"]');
    if (topToggle) {
      topToggle.setAttribute("aria-expanded", String(!collapsed));
      topToggle.setAttribute("aria-label", collapsed ? "Navigation öffnen" : "Navigation schließen");
      const icon = topToggle.querySelector("i");
      if (icon) icon.className = collapsed ? "fa-solid fa-bars text-lg" : "fa-solid fa-xmark text-lg";
    }
  }

  // Desktop sidebar visibility is controlled only by the menu button in the top bar.
  window.toggleSidebar = function () {
    if (mobileQuery.matches) {
      setMobileState("collapsed");
      return;
    }
    toggleDesktopSidebar();
  };

  sidebar.classList.add("sp-student-nav");
  syncViewportMode();
  if (typeof mobileQuery.addEventListener === "function") {
    mobileQuery.addEventListener("change", syncViewportMode);
  } else {
    mobileQuery.addListener(syncViewportMode);
  }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();