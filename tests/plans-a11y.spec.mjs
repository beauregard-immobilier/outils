import path from "node:path";
import { fileURLToPath } from "node:url";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const fixturesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const planAPath = path.join(fixturesDir, "plan-a.dxf");
const planBPath = path.join(fixturesDir, "plan-b.dxf");

async function expectNoSeriousOrCriticalAxeViolations(page, contextLabel) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const severe = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical"
  );

  expect(
    severe,
    `Violations axe-core (serious/critical) en état "${contextLabel}": ${JSON.stringify(
      severe.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => n.target),
      })),
      null,
      2
    )}`
  ).toEqual([]);
}

async function openPlans(page, files) {
  await page.locator("#file-input").setInputFiles(files);
  await expect(page.locator("#empty-state")).toHaveClass(/hidden/, { timeout: 10_000 });
  await expect(page.locator("#loading-overlay")).toHaveClass(/hidden/, { timeout: 10_000 });
}

test.describe("Visionneuse de plans — Accessibilité clavier, ARIA et axe-core", () => {
  test("État vide : sémantique #drop-box et zéro violation axe-core", async ({ page }) => {
    await page.goto("/plans/");

    const dropBox = page.locator("#drop-box");
    await expect(dropBox).not.toHaveAttribute("role", /.+/);
    await expect(dropBox).not.toHaveAttribute("tabindex", /.+/);
    await expect(dropBox).not.toHaveAttribute("aria-label", /.+/);

    const openBtn = page.locator("#btn-empty-open");
    await expect(openBtn).toBeVisible();
    await openBtn.focus();
    await expect(openBtn).toBeFocused();

    // Vérifier les régions live polies et l'absence de aria-live sur #status-coords
    for (const id of ["#live-banner-text", "#loading-stage", "#search-count", "#status-warning"]) {
      await expect(page.locator(id)).toHaveAttribute("role", "status");
      await expect(page.locator(id)).toHaveAttribute("aria-live", "polite");
    }
    await expect(page.locator("#status-coords")).not.toHaveAttribute("aria-live", /.+/);

    await expectNoSeriousOrCriticalAxeViolations(page, "vide");
  });

  test("Onglets de plans, présentations, recherche et isolation de calques au clavier", async ({
    page,
  }) => {
    await page.goto("/plans/");
    await openPlans(page, [planAPath, planBPath]);

    // 1. Axe-core en état plan ouvert
    await expectNoSeriousOrCriticalAxeViolations(page, "plan ouvert");

    // 2. Navigation clavier dans #tabs-bar (roving tabindex + flèches + fermeture)
    const docTabBtns = page.locator('#tabs-bar button[role="tab"].doc-tab-btn');
    await expect(docTabBtns).toHaveCount(2);
    // Le dernier fichier ouvert (plan-b.dxf) est actif
    await expect(docTabBtns.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(docTabBtns.nth(1)).toHaveAttribute("tabindex", "0");
    await expect(docTabBtns.nth(0)).toHaveAttribute("aria-selected", "false");
    await expect(docTabBtns.nth(0)).toHaveAttribute("tabindex", "-1");

    await docTabBtns.nth(1).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(docTabBtns.nth(0)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(docTabBtns.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(docTabBtns.nth(0)).toHaveAttribute("tabindex", "0");

    // Vérifier aria-label du bouton fermer frère
    const closeBtnB = page.locator("#tabs-bar .doc-tab").nth(1).locator(".doc-tab-close");
    await expect(closeBtnB).toHaveAttribute("aria-label", /Fermer le plan plan-b\.dxf/);

    // 3. Onglets de présentation (#layout-tabs)
    const layoutTabs = page.locator('#layout-tabs button[role="tab"].layout-tab');
    await expect(layoutTabs.first()).toHaveAttribute("aria-selected", "true");
    await expect(layoutTabs.first()).toHaveAttribute("tabindex", "0");
    if ((await layoutTabs.count()) > 1) {
      await layoutTabs.first().focus();
      await page.keyboard.press("ArrowRight");
      await expect(layoutTabs.nth(1)).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(layoutTabs.nth(1)).toHaveAttribute("aria-selected", "true");
      await page.keyboard.press("Home");
      await page.keyboard.press("Enter");
      await expect(layoutTabs.first()).toHaveAttribute("aria-selected", "true");
    }

    // 4. Recherche de texte : résultats en <button type="button" class="search-row">
    await page.locator("#tab-search").click();
    await expect(page.locator("#tab-search")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tab-layers")).toHaveAttribute("aria-selected", "false");

    await page.locator("#text-search-input").fill("Lot A01");
    const searchBtns = page.locator("#search-results button.search-row");
    await expect(searchBtns).toHaveCount(1);
    await expect(searchBtns.first()).toContainText("Lot A01");
    await searchBtns.first().focus();
    await expect(searchBtns.first()).toBeFocused();
    await page.keyboard.press("Enter");

    // 5. Calques : .layer-isolate atteignable et visible au focus clavier
    await page.locator("#tab-layers").click();
    await expect(page.locator("#tab-layers")).toHaveAttribute("aria-selected", "true");

    const firstIsolate = page.locator("#layers-list .layer-isolate").first();
    await firstIsolate.focus();
    await expect(firstIsolate).toBeFocused();
    await expect(firstIsolate).toHaveCSS("opacity", "1");

    await page.keyboard.press("Enter");
    await expect(page.locator("#layers-count")).toHaveText(/^1\//);

    // 6. Fermer plan-b.dxf via son bouton fermer au clavier
    await closeBtnB.focus();
    await page.keyboard.press("Enter");
    await expect(docTabBtns).toHaveCount(1);
  });

  test("Comparaison mode Rideau : slider clavier, boutons ±5 % et piste cliquable", async ({
    page,
  }) => {
    await page.goto("/plans/");
    await openPlans(page, [planAPath, planBPath]);

    // Activer plan-a.dxf puis comparer avec plan-b.dxf
    await page.locator('#tabs-bar button[role="tab"].doc-tab-btn').first().click();
    await page.locator("#tab-compare").click();
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "true");

    const selectB = page.locator("#compare-select-b");
    const optionValue = await selectB.locator("option").nth(1).getAttribute("value");
    await selectB.selectOption(optionValue);

    await expect(page.locator("#cmp-mode-bicolor")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cmp-mode-curtain")).toHaveAttribute("aria-pressed", "false");

    // Passer en mode Rideau
    await page.locator("#cmp-mode-curtain").click();
    await expect(page.locator("#cmp-mode-curtain")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#cmp-mode-bicolor")).toHaveAttribute("aria-pressed", "false");

    const handle = page.locator("#curtain-handle");
    await expect(handle).toBeVisible();
    await expect(handle).toHaveAttribute("role", "slider");
    await expect(handle).toHaveAttribute("aria-valuemin", "5");
    await expect(handle).toHaveAttribute("aria-valuemax", "95");

    // Axe-core en état comparaison Rideau
    await expectNoSeriousOrCriticalAxeViolations(page, "comparaison rideau");

    // Contrôle clavier du rideau
    await handle.focus();
    await expect(handle).toBeFocused();
    await page.keyboard.press("Home");
    await expect(handle).toHaveAttribute("aria-valuenow", "5");
    await page.keyboard.press("End");
    await expect(handle).toHaveAttribute("aria-valuenow", "95");
    await page.keyboard.press("PageDown");
    await expect(handle).toHaveAttribute("aria-valuenow", "85");
    await page.keyboard.press("ArrowLeft");
    await expect(handle).toHaveAttribute("aria-valuenow", "80");
    await page.keyboard.press("ArrowRight");
    await expect(handle).toHaveAttribute("aria-valuenow", "85");

    // Contrôles au pointeur unique (-5 %, +5 % et clic sur la piste)
    await page.locator("#btn-curtain-prev").click();
    await expect(handle).toHaveAttribute("aria-valuenow", "80");
    await page.locator("#btn-curtain-next").click();
    await expect(handle).toHaveAttribute("aria-valuenow", "85");

    const trackBox = await page.locator("#curtain-track").boundingBox();
    expect(trackBox).not.toBeNull();
    await page.mouse.click(trackBox.x + trackBox.width * 0.25, trackBox.y + trackBox.height / 2);
    const afterTrackVal = Number(await handle.getAttribute("aria-valuenow"));
    expect(afterTrackVal).toBeGreaterThanOrEqual(20);
    expect(afterTrackVal).toBeLessThanOrEqual(30);
  });

  test("Raccourcis à une touche désactivables et synchronisation des états ARIA", async ({
    page,
  }) => {
    await page.goto("/plans/");
    await openPlans(page, [planAPath]);

    const shortcutsBtn = page.locator("#btn-shortcuts-toggle");
    await expect(shortcutsBtn).toHaveAttribute("aria-pressed", "true");

    // Raccourci 'd' active l'outil Distance quand activé
    await page.keyboard.press("d");
    await expect(page.locator("#tool-distance")).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#tool-pan")).toHaveAttribute("aria-pressed", "false");

    // Revenir à Main via 'v'
    await page.keyboard.press("v");
    await expect(page.locator("#tool-pan")).toHaveAttribute("aria-pressed", "true");

    // Désactiver les raccourcis à une touche
    await shortcutsBtn.click();
    await expect(shortcutsBtn).toHaveAttribute("aria-pressed", "false");

    // Les touches 'd', 'a', 'c' ne doivent plus se déclencher
    await page.keyboard.press("d");
    await expect(page.locator("#tool-distance")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator("#tool-pan")).toHaveAttribute("aria-pressed", "true");

    await page.keyboard.press("c");
    await expect(page.locator("#tab-compare")).toHaveAttribute("aria-selected", "false");

    // États ARIA : accrochage, thème, panneau latéral
    const snapBtn = page.locator("#tool-snap");
    await expect(snapBtn).toHaveAttribute("aria-pressed", "true");
    await snapBtn.click();
    await expect(snapBtn).toHaveAttribute("aria-pressed", "false");

    const themeBtn = page.locator("#btn-theme");
    await expect(themeBtn).toHaveAttribute("aria-pressed", "false");
    await themeBtn.click();
    await expect(themeBtn).toHaveAttribute("aria-pressed", "true");

    const toggleSidebarBtn = page.locator("#btn-toggle-sidebar");
    await expect(toggleSidebarBtn).toHaveAttribute("aria-expanded", "true");
    await toggleSidebarBtn.click();
    await expect(toggleSidebarBtn).toHaveAttribute("aria-expanded", "false");
    await toggleSidebarBtn.click();
    await expect(toggleSidebarBtn).toHaveAttribute("aria-expanded", "true");

    // Persistance du réglage des raccourcis après rechargement
    await page.reload();
    await expect(page.locator("#btn-shortcuts-toggle")).toHaveAttribute("aria-pressed", "false");
  });
});
