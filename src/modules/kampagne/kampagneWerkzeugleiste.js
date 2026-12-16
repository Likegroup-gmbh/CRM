// kampagneWerkzeugleiste.js
// Zone 4 der Produktionsseite: Werkzeugleiste zwischen Tab-Leiste und Inhalt.
// Links Listenwahl und Ansicht (Liste-Slot), Suche und Filter. Rechts Zähler,
// Sekundär und Primär des Tabs, nie ein ⋯ (das sitzt in der Topbar, kampagneHeaderActions.js).
// Je Tab ein Block mit data-chrome, das CSS zeigt nur die des aktiven Tabs.

import { SearchInput } from '../../core/components/SearchInput.js';
import { renderSeitenButton } from '../../core/components/SeitenButton.js';
import { icon } from '../../core/icons/IconSystem.js';
import { getVisibleWorkflowTabs } from './workflowTabs.js';
import { renderWorkflowCreateChrome } from './KampagneWorkflowCreate.js';
import { renderListeSlots } from './workflowListeGeruest.js';
import { TAB_TOOLS_ID, TAB_VIEW_ID, renderChromeGeruest, renderViewGeruest } from './workflowChromeGeruest.js';
import { offenePlatzhalterBeschriftung } from '../kooperation/platzhalterAnlegen.js';
import { renderAuswertungAktion } from '../auswertung/auswertungPane.js';

const VIEW_TABS = ['produkte', 'personas', 'casting', 'konzepte', 'skripte', 'vertraege'];
const KATALOG_TABS = ['produkte', 'personas'];
const CREATE_TABS = ['briefing', 'casting', 'konzepte', 'skripte', 'vertraege'];

function block(klasse, tab, inner) {
  return `<div class="${klasse}" data-chrome="${tab}">${inner}</div>`;
}

function slot(id, inner) {
  return `<div class="kampagne-tab-slot" id="${id}">${inner}</div>`;
}

function renderKooperationenView({ searchQuery, kooperationFilter }) {
  const canTableLayout = window.canFeature?.('kampagneTableLayout') ?? false;
  return block('kampagne-tab-view', 'kooperationen', `
    ${SearchInput.render('kampagne-koop', { placeholder: 'Suchen...', currentValue: searchQuery || '' })}
    ${kooperationFilter ? kooperationFilter.renderToggle() : ''}
    <div class="view-toggle">
      <button id="btn-view-table" class="mdc-btn mdc-btn--secondary active" title="Tabelle">
        ${icon('table-grid')}
      </button>
      <button id="btn-view-kanban" class="mdc-btn mdc-btn--secondary" title="Kanban">
        ${icon('bookmark')}
      </button>
    </div>
    ${canTableLayout ? renderSeitenButton({ id: 'btn-column-visibility', icon: 'spalten', label: 'Spalten', title: 'Spaltenreihenfolge und Sichtbarkeit', attrs: { 'aria-haspopup': 'dialog', 'aria-expanded': 'false' } }) : ''}`);
}

function renderKooperationenAktionen(kooperationen = []) {
  const canCreate = window.canCreate?.('kooperation') ?? false;
  return block('kampagne-tab-aktionen', 'kooperationen', `
    <span class="platzhalter-offen" data-offene-platzhalter>${offenePlatzhalterBeschriftung(kooperationen)}</span>
    ${canCreate ? renderSeitenButton({ id: 'btn-new-kooperation', icon: 'hinzufuegen', label: 'Kooperation anlegen', variant: 'main' }) : ''}`);
}

/** Rechte Seite aller Tabs. Produkte, Personas, Casting und Konzepte rendern in ihren Slot erst nach dem Laden. */
export function renderWerkzeugAktionen(detail, kooperationen) {
  const auswertung = renderAuswertungAktion();
  return [
    renderKooperationenAktionen(kooperationen),
    ...KATALOG_TABS.map(tab => block('kampagne-tab-aktionen', tab, slot(TAB_TOOLS_ID[tab], renderChromeGeruest(tab, detail)))),
    ...CREATE_TABS.map(tab => block('kampagne-tab-aktionen', tab, renderWorkflowCreateChrome(tab, detail))),
    auswertung ? block('kampagne-tab-aktionen', 'auswertung', auswertung) : ''
  ].join('');
}

/**
 * @param {object} state - Render-State der Produktionsseite (linienDetail, searchQuery, kooperationFilter, kooperationen)
 */
export function renderWerkzeugleiste(state) {
  const detail = state.linienDetail;
  const tabs = getVisibleWorkflowTabs().map(t => t.id);
  const views = VIEW_TABS
    .map(tab => block('kampagne-tab-view', tab, slot(TAB_VIEW_ID[tab], renderViewGeruest(tab, detail))))
    .join('');
  return `
    <div class="kampagne-werkzeugleiste">
      <div class="kampagne-werkzeugleiste__links">
        ${renderListeSlots(tabs, detail)}
        ${renderKooperationenView(state)}
        ${views}
      </div>
      <div class="kampagne-werkzeugleiste__rechts">
        ${renderWerkzeugAktionen(detail, state.kooperationen)}
      </div>
    </div>`;
}
