// kampagneHeaderActions.js
// Zone 1 der Kampagnen- und Produktionsseite: Aktionen oben rechts in der Topbar.
// Pro Tab ein Block (.kampagne-tab-chrome[data-chrome]): Sekundär | Primär | ⋯ (immer ganz rechts).
// Das ⋯-Menü gruppiert mit Zwischenüberschriften: erst die Einträge des Tabs, dann „Produktion“
// (Name, Budget, Löschen). Tabs ohne eigenes Menü bekommen eines nur mit „Produktion“.
// Ansichts-Steuerung (Suche, Filter, Ansicht) bleibt in der Titelzeile (MainRenderer).

import { OVERFLOW_ICON, renderToolbarMenu, renderToolbarMenuItem, setToolbarMenuSeitenAbschnitt } from '../../core/components/ToolbarMenu.js';
import { renderProduktionAbschnitt, renderProduktionMenuFallback } from './produktionMenue.js';
import { icon } from '../../core/icons/IconSystem.js';
import { mountHeaderPageActions } from '../../core/navigation/headerPageActions.js';
import { renderWorkflowCreateChrome } from './KampagneWorkflowCreate.js';
import { renderAuswertungChrome } from '../auswertung/auswertungPane.js';
import { TAB_TOOLS_ID, renderChromeGeruest } from './workflowChromeGeruest.js';

export { TAB_TOOLS_ID };

const SHARE_ICON = `
  <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 256 256">
    <path d="M229.66,109.66l-48,48a8,8,0,0,1-11.32-11.32L204.69,112H165a88,88,0,0,0-85.23,66,8,8,0,0,1-15.5-4A103.94,103.94,0,0,1,165,96h39.71L170.34,61.66a8,8,0,0,1,11.32-11.32l48,48A8,8,0,0,1,229.66,109.66ZM192,208H40V88a8,8,0,0,0-16,0V216a8,8,0,0,0,8,8H192a8,8,0,0,0,0-16Z" />
  </svg>`;

function renderKooperationenActions() {
  const canCreateKooperation = window.canCreate?.('kooperation') ?? false;
  const canShare = typeof window.isInternal === 'function' && window.isInternal();
  const canTableLayout = window.canFeature?.('kampagneTableLayout') ?? false;

  const items = [
    canCreateKooperation
      ? renderToolbarMenuItem({ id: 'btn-new-platzhalter', title: 'Kooperation ohne Creator vormerken', icon: icon('plus-lg'), label: 'Platzhalter anlegen' })
      : '',
    canShare
      ? renderToolbarMenuItem({ id: 'btn-share-kampagne', title: 'Liste per E-Mail teilen', icon: SHARE_ICON, label: 'Teilen' })
      : '',
    canTableLayout
      ? renderToolbarMenuItem({ id: 'btn-column-visibility', title: 'Spaltenreihenfolge und Sichtbarkeit', icon: icon('adjustments-horizontal'), label: 'Tabelle anpassen' })
      : ''
  ].join('');

  // Ohne Einträge (Investor) rendert der Tab kein eigenes Menü, dann greift das Menü nur mit „Produktion“.
  return `
      ${canCreateKooperation ? '<button id="btn-new-kooperation" class="mdc-btn">Kooperation anlegen</button>' : ''}
      ${items ? renderToolbarMenu({ toggleId: 'btn-kampagne-toolbar-menu', toggleIcon: OVERFLOW_ICON, itemsHtml: items, sektion: 'Kooperationen' }) : ''}`;
}

function chromeBlock(tab, inner) {
  return `<div class="kampagne-tab-chrome" data-chrome="${tab}">${inner}</div>`;
}

function renderToolsSlot(tab, detail) {
  return chromeBlock(tab, `
      <div class="kampagne-tab-slot" id="${TAB_TOOLS_ID[tab]}">${renderChromeGeruest(tab, detail)}</div>
      ${renderProduktionMenuFallback(detail.produktion)}`);
}

export function renderProduktionHeaderActions(detail) {
  // Zuerst: die Menüs der Tabs übernehmen den Abschnitt beim Rendern, auch später beim Nachladen.
  setToolbarMenuSeitenAbschnitt(renderProduktionAbschnitt(detail.produktion));
  const auswertung = renderAuswertungChrome();
  return `
    ${chromeBlock('kooperationen', `${renderKooperationenActions()}${renderProduktionMenuFallback(detail.produktion)}`)}
    ${chromeBlock('briefing', renderWorkflowCreateChrome('briefing', detail))}
    ${renderToolsSlot('produkte', detail)}
    ${renderToolsSlot('personas', detail)}
    ${chromeBlock('casting', renderWorkflowCreateChrome('casting', detail))}
    ${chromeBlock('konzepte', renderWorkflowCreateChrome('konzepte', detail))}
    ${chromeBlock('skripte', renderWorkflowCreateChrome('skripte', detail))}
    ${chromeBlock('vertraege', renderWorkflowCreateChrome('vertraege', detail))}
    ${auswertung ? chromeBlock('auswertung', auswertung) : ''}
  `;
}

export function renderKampagneHeaderActions() {
  const canEdit = window.canEdit?.('kampagne') ?? false;
  const canCreateBriefing = window.canCreate?.('briefing') ?? false;
  return `
    <div class="header-page-actions__group">
      ${canEdit ? '<button type="button" id="btn-edit-kampagne" class="mdc-btn mdc-btn--secondary">Bearbeiten</button>' : ''}
      ${canCreateBriefing ? '<button type="button" id="btn-new-produktion" class="mdc-btn">Produktion anlegen</button>' : ''}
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
