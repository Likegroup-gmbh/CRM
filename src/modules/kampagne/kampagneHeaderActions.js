// kampagneHeaderActions.js
// Zone 1 der Kampagnen- und Produktionsseite: Seitenaktionen oben rechts in der Topbar.
// Pro Tab ein Block (.kampagne-tab-chrome[data-chrome]): Teilen (Ghost) · Kunde einladen (Secondary) | ⋯.
// Genau ein ⋯ pro Seite: erst die Einträge des Tabs, dann „Produktion“ (Name, Budget, Löschen).
// Teilen und Kunde einladen stehen nie im ⋯, sondern als Buttons davor.
// Tabs ohne eigenes Menü bekommen eines nur mit „Produktion“.
// Anlegen, Suche, Filter und Ansicht stehen in der Werkzeugleiste über dem Inhalt (kampagneWerkzeugleiste.js).

import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem, setToolbarMenuSeitenAbschnitt } from '../../core/components/ToolbarMenu.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { renderTeilenKnopf } from '../../core/components/shareTeilenKnopf.js';
import { KampagneUtils } from './KampagneUtils.js';
import { renderProduktionAbschnitt, renderProduktionMenuFallback } from './produktionMenue.js';
import { icon } from '../../core/icons/IconSystem.js';
import { mountHeaderPageActions } from '../../core/navigation/headerPageActions.js';
import { renderWorkflowSeitenAktionen } from './KampagneWorkflowCreate.js';
import { renderAuswertungMenu, renderAuswertungSeitenAktionen } from '../auswertung/auswertungPane.js';
import { TAB_MENU_ID, TAB_TOOLS_ID, renderMenuGeruest } from './workflowChromeGeruest.js';
import { WORKFLOW_TABS, internGesperrt } from './workflowTabs.js';

export { TAB_TOOLS_ID };

function renderKooperationenMenu() {
  const canCreateKooperation = window.canCreate?.('kooperation') ?? false;
  const items = canCreateKooperation
    ? renderToolbarMenuItem({ id: 'btn-new-platzhalter', title: 'Kooperation ohne Creator vormerken', icon: icon('plus-lg'), label: 'Platzhalter anlegen' })
    : '';

  // Ohne Einträge (Investor) rendert der Tab kein eigenes Menü, dann greift das Menü nur mit „Produktion“.
  return items ? renderToolbarMenu({ toggleId: 'btn-kampagne-toolbar-menu', toggleIcon: OVERFLOW_ICON, itemsHtml: items, sektion: 'Kooperationen' }) : '';
}

function renderKooperationenSeitenAktionen(detail) {
  return renderTeilenKnopf({
    entityType: 'kampagne',
    entityId: detail.kampagneId,
    entityName: KampagneUtils.getDisplayName(detail.kampagneData) || detail.kampagneData?.kampagnenname || '',
    id: 'btn-share-kampagne',
  });
}

/** Teilen und Kunde einladen eines Tabs, links vom ⋯. Tabs ohne beides bleiben leer. */
function renderTabSeitenAktionen(tab, detail) {
  if (tab === 'kooperationen') return renderKooperationenSeitenAktionen(detail);
  if (tab === 'auswertung') return renderAuswertungSeitenAktionen();
  return renderWorkflowSeitenAktionen(tab, detail);
}

/** Eigenes Menü des Tabs; Casting, Konzepte und Produkte rendern es erst nach dem Laden in ihren Slot. */
function renderTabMenu(tab, detail) {
  if (TAB_MENU_ID[tab]) return `<div class="kampagne-tab-slot" id="${TAB_MENU_ID[tab]}">${renderMenuGeruest(tab, detail)}</div>`;
  if (tab === 'kooperationen') return renderKooperationenMenu();
  if (tab === 'auswertung') return renderAuswertungMenu();
  return '';
}

export function renderProduktionHeaderActions(detail) {
  // Zuerst: die Menüs der Tabs übernehmen den Abschnitt beim Rendern, auch später beim Nachladen.
  setToolbarMenuSeitenAbschnitt(renderProduktionAbschnitt(detail.produktion));
  const fallback = renderProduktionMenuFallback(detail.produktion);
  return WORKFLOW_TABS.filter(t => !t.intern || !internGesperrt()).map(({ id }) => `
    <div class="kampagne-tab-chrome" data-chrome="${id}">${renderTabSeitenAktionen(id, detail)}${renderTabMenu(id, detail)}${fallback}</div>`).join('');
}

export function renderKampagneHeaderActions() {
  const canEdit = window.canEdit?.('kampagne') ?? false;
  const canCreateBriefing = window.canCreate?.('briefing') ?? false;
  return `
    <div class="header-page-actions__group">
      ${canEdit ? renderSeitenButton({ id: 'btn-edit-kampagne', icon: 'bearbeiten', label: 'Bearbeiten', variant: 'secondary' }) : ''}
      ${canCreateBriefing ? renderSeitenButton({ id: 'btn-new-produktion', icon: 'hinzufuegen', label: 'Produktion anlegen', variant: 'main' }) : ''}
    </div>`;
}

/** Topbar für die aktuelle Ansicht setzen. Vor setupEvents aufrufen, die Handler suchen per ID. */
export function mountKampagneHeaderActions(detail) {
  if (detail.mode === 'overview') {
    setToolbarMenuSeitenAbschnitt('');
    mountHeaderPageActions(renderKampagneHeaderActions());
    return;
  }
  mountHeaderPageActions(renderProduktionHeaderActions(detail), { workflow: detail.activeWorkflowTab });
}
