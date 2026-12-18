/**
 * Module d'accessibilité clavier, ARIA et commandes alternatives pour la visionneuse de plans.
 * Complète le bundle statique sans modifier les fichiers minifiés.
 */

const SHORTCUTS_STORAGE_KEY = "beauregard.plans.shortcutsEnabled";
const SINGLE_CHAR_SHORTCUTS = new Set(["f", "v", "d", "a", "l", "c", "+", "=", "-"]);

function initA11y() {
  initDropBoxSemantics();
  initShortcutsToggle();
  initAriaStateSync();
  initSidebarTablist();
  initDocumentTabsA11y();
  initLayoutTabsA11y();
  initSearchResultsA11y();
  initLayersListA11y();
  initCurtainA11y();
}

/* -------------------------------------------------------------------------- */
/* Requirement 1: #drop-box semantics (keep drag-and-drop, sole button inside) */
/* -------------------------------------------------------------------------- */
function initDropBoxSemantics() {
  const dropBox = document.getElementById("drop-box");
  if (!dropBox) return;

  dropBox.removeAttribute("role");
  dropBox.removeAttribute("tabindex");
  dropBox.removeAttribute("aria-label");

  // Neutralise les écouteurs click/keydown attachés par le bundle sur #drop-box
  // sans perturber le bouton natif #btn-empty-open ni le glisser-déposer global.
  dropBox.addEventListener(
    "click",
    (event) => {
      if (!event.target.closest("#btn-empty-open")) {
        event.stopImmediatePropagation();
      }
    },
    true
  );

  dropBox.addEventListener(
    "keydown",
    (event) => {
      if (!event.target.closest("#btn-empty-open")) {
        event.stopImmediatePropagation();
      }
    },
    true
  );
}

/* -------------------------------------------------------------------------- */
/* Requirement 6: Guard single-character shortcuts with persisted toggle      */
/* -------------------------------------------------------------------------- */
function initShortcutsToggle() {
  const toggleBtn = document.getElementById("btn-shortcuts-toggle");
  let shortcutsEnabled = true;

  try {
    const stored = window.localStorage.getItem(SHORTCUTS_STORAGE_KEY);
    if (stored === "false") shortcutsEnabled = false;
  } catch {
    // Stockage local indisponible
  }

  const syncToggleUI = () => {
    if (!toggleBtn) return;
    toggleBtn.setAttribute("aria-pressed", String(shortcutsEnabled));
    toggleBtn.classList.toggle("active", shortcutsEnabled);
    toggleBtn.title = shortcutsEnabled
      ? "Raccourcis à une touche activés (V, D, A, F, L, C, +, -) — cliquer pour désactiver"
      : "Raccourcis à une touche désactivés — cliquer pour activer";
  };

  syncToggleUI();

  toggleBtn?.addEventListener("click", () => {
    shortcutsEnabled = !shortcutsEnabled;
    try {
      window.localStorage.setItem(SHORTCUTS_STORAGE_KEY, String(shortcutsEnabled));
    } catch {
      // Ignorer les erreurs de quota / mode privé
    }
    syncToggleUI();
  });

  // Intercepte en phase de capture avant l'écouteur bubble du bundle.
  window.addEventListener(
    "keydown",
    (event) => {
      const target = event.target;
      const isEditable =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "SELECT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isEditable) return;

      // Laisser passer Cmd/Ctrl+F, Escape, etc.
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const keyLower = event.key.toLowerCase();
      if (!SINGLE_CHAR_SHORTCUTS.has(keyLower)) return;

      if (!shortcutsEnabled) {
        event.stopImmediatePropagation();
      }
    },
    true
  );
}

/* -------------------------------------------------------------------------- */
/* Requirement 7: Synchronize ARIA states across toolbar, sidebar, compare    */
/* -------------------------------------------------------------------------- */
function initAriaStateSync() {
  const pressedIds = [
    "tool-pan",
    "tool-distance",
    "tool-area",
    "tool-snap",
    "cmp-mode-bicolor",
    "cmp-mode-original",
    "cmp-mode-curtain",
  ];

  const syncPressed = (el) => {
    el.setAttribute("aria-pressed", String(el.classList.contains("active")));
  };

  for (const id of pressedIds) {
    const el = document.getElementById(id);
    if (!el) continue;
    syncPressed(el);
    new MutationObserver(() => syncPressed(el)).observe(el, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  // Bouton thème (fond clair / fond sombre)
  const themeBtn = document.getElementById("btn-theme");
  const themeLabel = document.getElementById("theme-label");
  if (themeBtn && themeLabel) {
    const syncTheme = () => {
      const isDark = themeLabel.textContent?.trim().toLowerCase().includes("sombre") ?? false;
      themeBtn.setAttribute("aria-pressed", String(isDark));
    };
    syncTheme();
    new MutationObserver(syncTheme).observe(themeLabel, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  // Bouton afficher/masquer le panneau latéral
  const sidebar = document.getElementById("sidebar");
  const toggleSidebarBtn = document.getElementById("btn-toggle-sidebar");
  if (sidebar && toggleSidebarBtn) {
    const syncSidebarExpanded = () => {
      const expanded = !sidebar.classList.contains("hidden");
      toggleSidebarBtn.setAttribute("aria-expanded", String(expanded));
    };
    syncSidebarExpanded();
    new MutationObserver(syncSidebarExpanded).observe(sidebar, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Shared roving tabindex + arrow key helper for tablists                     */
/* -------------------------------------------------------------------------- */
function bindTablistKeyboard(container, getTabs, onActivate) {
  container.addEventListener("keydown", (event) => {
    const tabs = getTabs();
    if (tabs.length === 0) return;

    const currentIndex = tabs.indexOf(document.activeElement);
    if (currentIndex === -1) return;

    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    tabs.forEach((tab, idx) => {
      tab.setAttribute("tabindex", idx === nextIndex ? "0" : "-1");
    });
    const targetTab = tabs[nextIndex];
    targetTab.focus();
    if (onActivate) {
      onActivate(targetTab);
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Requirement 7: Sidebar panel switch tablist                                */
/* -------------------------------------------------------------------------- */
function initSidebarTablist() {
  const tablist = document.querySelector(".toolbar-tablist");
  const tabIds = ["tab-layers", "tab-search", "tab-compare"];
  const tabs = tabIds.map((id) => document.getElementById(id)).filter(Boolean);
  if (!tablist || tabs.length === 0) return;

  const syncTabs = () => {
    for (const tab of tabs) {
      const selected = tab.classList.contains("active");
      tab.setAttribute("aria-selected", String(selected));
      tab.setAttribute("tabindex", selected ? "0" : "-1");
    }
  };

  syncTabs();
  for (const tab of tabs) {
    new MutationObserver(syncTabs).observe(tab, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  bindTablistKeyboard(
    tablist,
    () => tabs,
    (targetTab) => targetTab.click()
  );
}

/* -------------------------------------------------------------------------- */
/* Requirement 2: Document tabs (#tabs-bar) as accessible tablist             */
/* -------------------------------------------------------------------------- */
function initDocumentTabsA11y() {
  const tabsBar = document.getElementById("tabs-bar");
  const docTablist = document.getElementById("doc-tablist");
  if (!tabsBar) return;

  let restoreFocusToActiveTab = false;
  let isEnhancing = false;

  const enhanceTabs = () => {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      const docTabs = Array.from(tabsBar.querySelectorAll(":scope > .doc-tab"));
      let activeButton = null;
      const ownedIds = [];

      docTabs.forEach((wrapper, index) => {
        const isActive = wrapper.classList.contains("active");
        const titleText = wrapper.getAttribute("title") || "";

        // Retirer role="tab" du conteneur qui englobe aussi le bouton Fermer
        wrapper.removeAttribute("role");

        let tabBtn = wrapper.querySelector(":scope > .doc-tab-btn");
        const closeBtn = wrapper.querySelector(":scope > .doc-tab-close");
        const nameEl = wrapper.querySelector(".doc-tab-name");
        const fileName = nameEl?.textContent?.trim() || "ce plan";

        if (!tabBtn) {
          tabBtn = document.createElement("button");
          tabBtn.type = "button";
          tabBtn.className = "doc-tab-btn";
          tabBtn.setAttribute("role", "tab");
          if (titleText) tabBtn.title = titleText;

          const fmtEl = wrapper.querySelector(":scope > .doc-tab-fmt");
          if (fmtEl) tabBtn.appendChild(fmtEl);
          if (nameEl) tabBtn.appendChild(nameEl);

          tabBtn.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              restoreFocusToActiveTab = true;
            }
          });

          wrapper.insertBefore(tabBtn, closeBtn || wrapper.firstChild);
        }

        const tabId = `doc-tab-btn-${index}`;
        tabBtn.id = tabId;
        ownedIds.push(tabId);
        tabBtn.setAttribute("aria-selected", String(isActive));
        tabBtn.setAttribute("tabindex", isActive ? "0" : "-1");
        if (isActive) activeButton = tabBtn;

        if (closeBtn) {
          closeBtn.setAttribute("aria-label", `Fermer le plan ${fileName}`);
        }
      });

      if (docTablist) {
        if (ownedIds.length > 0) {
          docTablist.setAttribute("aria-owns", ownedIds.join(" "));
        } else {
          docTablist.removeAttribute("aria-owns");
        }
      }

      if (!activeButton && docTabs.length > 0) {
        const firstBtn = docTabs[0].querySelector(".doc-tab-btn");
        if (firstBtn) firstBtn.setAttribute("tabindex", "0");
      }

      if (restoreFocusToActiveTab && activeButton) {
        restoreFocusToActiveTab = false;
        activeButton.focus();
      }
    } finally {
      isEnhancing = false;
    }
  };

  new MutationObserver(enhanceTabs).observe(tabsBar, { childList: true });
  enhanceTabs();

  bindTablistKeyboard(tabsBar, () =>
    Array.from(tabsBar.querySelectorAll('button[role="tab"].doc-tab-btn'))
  );
}

/* -------------------------------------------------------------------------- */
/* Requirement 2: Layout tabs (#layout-tabs) as accessible tablist            */
/* -------------------------------------------------------------------------- */
function initLayoutTabsA11y() {
  const layoutTabs = document.getElementById("layout-tabs");
  if (!layoutTabs) return;

  let restoreFocusToActive = false;
  let isEnhancing = false;

  const enhanceLayoutTabs = () => {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      const buttons = Array.from(layoutTabs.querySelectorAll(":scope > button.layout-tab"));
      let activeBtn = null;

      for (const btn of buttons) {
        const isActive = btn.classList.contains("active");
        btn.setAttribute("role", "tab");
        btn.setAttribute("aria-selected", String(isActive));
        btn.setAttribute("tabindex", isActive ? "0" : "-1");
        if (isActive) activeBtn = btn;

        if (!btn.dataset.a11yBound) {
          btn.dataset.a11yBound = "true";
          btn.addEventListener("keydown", (event) => {
            if (event.key === "Enter" || event.key === " ") {
              restoreFocusToActive = true;
            }
          });
        }
      }

      if (!activeBtn && buttons.length > 0) {
        buttons[0].setAttribute("tabindex", "0");
      }

      if (restoreFocusToActive && activeBtn) {
        restoreFocusToActive = false;
        activeBtn.focus();
      }
    } finally {
      isEnhancing = false;
    }
  };

  new MutationObserver(enhanceLayoutTabs).observe(layoutTabs, { childList: true });
  enhanceLayoutTabs();

  bindTablistKeyboard(layoutTabs, () =>
    Array.from(layoutTabs.querySelectorAll('button[role="tab"].layout-tab'))
  );
}

/* -------------------------------------------------------------------------- */
/* Requirement 3: Convert div.search-row to native <button type="button">     */
/* -------------------------------------------------------------------------- */
function initSearchResultsA11y() {
  const searchResults = document.getElementById("search-results");
  if (!searchResults) return;

  let isEnhancing = false;

  const enhanceSearchRows = () => {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      const divRows = Array.from(searchResults.querySelectorAll(":scope > div.search-row"));
      for (const row of divRows) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "search-row";
        while (row.firstChild) {
          btn.appendChild(row.firstChild);
        }
        btn.addEventListener("click", () => {
          row.dispatchEvent(new MouseEvent("click", { bubbles: false, cancelable: true }));
        });
        row.replaceWith(btn);
      }
    } finally {
      isEnhancing = false;
    }
  };

  new MutationObserver(enhanceSearchRows).observe(searchResults, { childList: true });
  enhanceSearchRows();
}

/* -------------------------------------------------------------------------- */
/* Requirement 4: Layer controls labels, ARIA states & focus restoration      */
/* -------------------------------------------------------------------------- */
function initLayersListA11y() {
  const layersList = document.getElementById("layers-list");
  if (!layersList) return;

  let pendingFocus = null;
  let isEnhancing = false;

  layersList.addEventListener(
    "click",
    (event) => {
      const btn = event.target.closest("button.layer-eye, button.layer-isolate");
      if (!btn) return;
      const row = btn.closest(".layer-row");
      const name = row?.querySelector(".layer-name")?.textContent?.trim();
      if (name) {
        pendingFocus = {
          name,
          kind: btn.classList.contains("layer-isolate") ? "layer-isolate" : "layer-eye",
        };
      }
    },
    true
  );

  const enhanceLayers = () => {
    if (isEnhancing) return;
    isEnhancing = true;
    try {
      const rows = Array.from(layersList.querySelectorAll(":scope > .layer-row"));
      for (const row of rows) {
        const name = row.querySelector(".layer-name")?.textContent?.trim() || "calque";
        const isVisible = !row.classList.contains("hidden-layer");

        const eyeBtn = row.querySelector(".layer-eye");
        if (eyeBtn) {
          eyeBtn.setAttribute("aria-pressed", String(isVisible));
          eyeBtn.setAttribute(
            "aria-label",
            isVisible ? `Masquer le calque ${name}` : `Afficher le calque ${name}`
          );
          const svg = eyeBtn.querySelector("svg");
          if (svg) {
            svg.setAttribute("aria-hidden", "true");
            svg.setAttribute("focusable", "false");
          }
        }

        const isolateBtn = row.querySelector(".layer-isolate");
        if (isolateBtn) {
          isolateBtn.setAttribute("aria-label", `Isoler le calque ${name}`);
        }

        if (pendingFocus && pendingFocus.name === name) {
          const targetBtn = row.querySelector(`.${pendingFocus.kind}`);
          if (targetBtn) {
            targetBtn.focus();
          }
          pendingFocus = null;
        }
      }
    } finally {
      isEnhancing = false;
    }
  };

  new MutationObserver(enhanceLayers).observe(layersList, { childList: true });
  enhanceLayers();
}

/* -------------------------------------------------------------------------- */
/* Requirement 5: Curtain slider keyboard & single-pointer controls           */
/* -------------------------------------------------------------------------- */
function initCurtainA11y() {
  const stage = document.getElementById("canvas-stage");
  const handle = document.getElementById("curtain-handle");
  const controls = document.getElementById("curtain-controls");
  const prevBtn = document.getElementById("btn-curtain-prev");
  const nextBtn = document.getElementById("btn-curtain-next");
  const track = document.getElementById("curtain-track");
  const trackFill = document.getElementById("curtain-track-fill");
  const percentEl = document.getElementById("curtain-percent");

  if (!stage || !handle) return;

  const getCurrentPercent = () => {
    const raw = parseFloat(handle.style.left);
    if (Number.isFinite(raw)) {
      return Math.max(5, Math.min(95, Math.round(raw)));
    }
    const attr = parseInt(handle.getAttribute("aria-valuenow") || "50", 10);
    return Number.isFinite(attr) ? Math.max(5, Math.min(95, attr)) : 50;
  };

  const syncCurtainUI = () => {
    const hidden = handle.classList.contains("hidden");
    controls?.classList.toggle("hidden", hidden);

    const pct = getCurrentPercent();
    handle.setAttribute("aria-valuenow", String(pct));
    handle.setAttribute("aria-valuetext", `${pct} %`);
    if (trackFill) trackFill.style.width = `${pct}%`;
    if (percentEl) percentEl.textContent = `${pct} %`;
  };

  const setCurtainPercent = (targetPercent) => {
    const pct = Math.max(5, Math.min(95, Math.round(targetPercent)));
    const ratio = pct / 100;
    const rect = stage.getBoundingClientRect();

    if (rect.width > 0) {
      const clientX = rect.left + ratio * rect.width;
      const origCapture = handle.setPointerCapture;
      handle.setPointerCapture = () => {};
      try {
        handle.dispatchEvent(
          new PointerEvent("pointerdown", {
            bubbles: false,
            cancelable: true,
            clientX,
            pointerId: 1,
          })
        );
        handle.dispatchEvent(
          new PointerEvent("pointermove", {
            bubbles: false,
            cancelable: true,
            clientX,
            pointerId: 1,
          })
        );
        handle.dispatchEvent(
          new PointerEvent("pointerup", {
            bubbles: false,
            cancelable: true,
            clientX,
            pointerId: 1,
          })
        );
      } finally {
        handle.setPointerCapture = origCapture;
      }
    } else {
      handle.style.left = `${pct}%`;
    }

    syncCurtainUI();
  };

  handle.addEventListener("keydown", (event) => {
    const current = getCurrentPercent();
    const step = event.shiftKey ? 1 : 5;
    let next = null;

    if (event.key === "ArrowLeft") {
      next = current - step;
    } else if (event.key === "ArrowRight") {
      next = current + step;
    } else if (event.key === "PageDown") {
      next = current - 10;
    } else if (event.key === "PageUp") {
      next = current + 10;
    } else if (event.key === "Home") {
      next = 5;
    } else if (event.key === "End") {
      next = 95;
    } else {
      return;
    }

    event.preventDefault();
    setCurtainPercent(next);
  });

  prevBtn?.addEventListener("click", () => {
    setCurtainPercent(getCurrentPercent() - 5);
  });

  nextBtn?.addEventListener("click", () => {
    setCurtainPercent(getCurrentPercent() + 5);
  });

  track?.addEventListener("click", (event) => {
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    setCurtainPercent(ratio * 100);
  });

  new MutationObserver(syncCurtainUI).observe(handle, {
    attributes: true,
    attributeFilter: ["class", "style"],
  });

  syncCurtainUI();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initA11y, { once: true });
} else {
  initA11y();
}
