// AuftragListShell.js
// Seitengerüst der Aufträge nach dem Zonenmodell (Paper „Aufträge · Liste“ und „Entwurf · Aufträge · Kalender“):
// Z3 Tabs „Aufträge | Contracts“, Z4 Werkzeugleiste (Suche, Liste | Kalender, Filter; rechts Auswahl bzw. Export),
// darunter Tabelle oder Kalender. Die Leiste bleibt beim Ansichtswechsel stehen, damit der Thumb gleiten kann
// und Suche und Filter ihren Zustand behalten. Was nicht zur Ansicht passt, blendet `syncWerkzeugleiste` aus.

import { AuftragList } from './AuftragListCore.js';
import { SearchInput } from '../../core/components/SearchInput.js';
import { renderSegmentSwitch, bindSegmentSwitches, setSegmentValue, moveSegmentThumb } from '../../core/components/SegmentSwitch.js';
import { tableExport } from '../../core/TableExport.js';
import { icon } from '../../core/icons/IconSystem.js';

const ANSICHT_ATTR = 'data-auftrag-ansicht';
const ANSICHTEN = [
  { value: 'list', label: 'Liste' },
  { value: 'calendar', label: 'Kalender' }
];
AuftragList.prototype.render = async function() {
  window.setHeadline('Aufträge');

  window.setContentSafely(window.content, `
    <div class="auftrag-liste">
      ${this.renderTabNavigation()}
      ${this.renderWerkzeugleiste()}
      <div id="page-tab-content"></div>
    </div>
  `);
  this._shellRendered = true;

  this.renderAuftraegeContent();
  this.bindWerkzeugleiste();
  this.syncWerkzeugleiste();
  await this.initializeFilterBar();
  if (this.isCalendarView()) await this.initCashFlowCalendar();
};

AuftragList.prototype.isCalendarView = function() {
  return this.currentView === 'calendar' && this.activeTab !== 'contracts';
};

AuftragList.prototype.renderTabNavigation = function() {
  if (!window.canViewContracts?.()) return '';
  const isContracts = this.activeTab === 'contracts';
  return `
    <div class="tab-navigation auftrag-tabs" role="tablist">
      <button type="button" class="tab-button ${!isContracts ? 'active' : ''}" data-tab="auftraege" role="tab" aria-selected="${!isContracts}">
        Aufträge<span class="tab-count" data-tab-count="auftraege">0</span>
      </button>
      <button type="button" class="tab-button ${isContracts ? 'active' : ''}" data-tab="contracts" role="tab" aria-selected="${isContracts}">
        Contracts<span class="tab-count" data-tab-count="contracts">0</span>
      </button>
    </div>
  `;
};

AuftragList.prototype.renderAuswahlButtons = function() {
  if (!this.isAdmin) return '';
  return `
    <div class="auftrag-auswahl" data-auftrag-nur="liste">
      <span id="selected-count" class="auftrag-auswahl__zahl" style="display:none;">0 ausgewählt</span>
      <button type="button" id="btn-select-all" class="mdc-btn mdc-btn--secondary">${icon('check-circle')} Alle auswählen</button>
      <button type="button" id="btn-deselect-all" class="mdc-btn mdc-btn--secondary" style="display:none;">${icon('x-mark')} Auswahl aufheben</button>
      <button type="button" id="btn-delete-selected" class="mdc-btn mdc-btn--delete" style="display:none;">${icon('trash')} Ausgewählte löschen</button>
    </div>
  `;
};

AuftragList.prototype.renderWerkzeugleiste = function() {
  const isContracts = this.activeTab === 'contracts';
  return `
    <div class="kampagne-werkzeugleiste auftrag-werkzeugleiste" data-auftrag-leiste>
      <div class="kampagne-werkzeugleiste__links">
        <div class="auftrag-werkzeugleiste__suche" data-auftrag-suche>
          ${SearchInput.render('auftrag', {
            placeholder: isContracts ? 'Contract suchen...' : 'Auftrag suchen...',
            currentValue: this.searchQuery
          })}
        </div>
        ${renderSegmentSwitch({ id: 'Ansicht', options: ANSICHTEN, value: isContracts ? 'list' : this.currentView, attr: ANSICHT_ATTR })}
        ${!this.isKunde ? '<div id="filter-dropdown-container" data-auftrag-nur="liste"></div>' : ''}
        <div id="filter-dropdown-container-cashflow" data-auftrag-nur="kalender"></div>
      </div>
      <div class="auftrag-werkzeugleiste__rechts">
        ${this.renderAuswahlButtons()}
        <div data-auftrag-nur="kalender">
          ${tableExport.renderExportButton('cashflow', { variant: 'ghost', chevron: true })}
        </div>
      </div>
    </div>
  `;
};

AuftragList.prototype.bindWerkzeugleiste = function() {
  this._werkzeugleisteAbort?.abort();
  this._werkzeugleisteAbort = new AbortController();
  const { signal } = this._werkzeugleisteAbort;

  SearchInput.bind('auftrag', (value) => this.handleSearch(value), signal);

  const leiste = document.querySelector('[data-auftrag-leiste]');
  const unbindSegment = bindSegmentSwitches(leiste, (_id, view) => this.switchView(view), { attr: ANSICHT_ATTR });
  signal.addEventListener('abort', unbindSegment);
};

/** Zustand der Leiste: `liste` (Aufträge-Tabelle), `kalender` oder `contracts`. */
AuftragList.prototype.syncWerkzeugleiste = function() {
  const leiste = document.querySelector('[data-auftrag-leiste]');
  if (!leiste) return;

  const isContracts = this.activeTab === 'contracts';
  const zustand = isContracts ? 'contracts' : this.isCalendarView() ? 'kalender' : 'liste';

  leiste.querySelectorAll('[data-auftrag-nur]').forEach(el => {
    el.hidden = el.dataset.auftragNur !== zustand;
  });
  const suche = leiste.querySelector('[data-auftrag-suche]');
  if (suche) suche.hidden = zustand === 'kalender';

  const searchInput = document.getElementById('auftrag-search-input');
  if (searchInput) searchInput.placeholder = isContracts ? 'Contract suchen...' : 'Auftrag suchen...';

  const gruppe = leiste.querySelector(`[${ANSICHT_ATTR}]`);
  gruppe?.querySelectorAll(`[${ANSICHT_ATTR}-opt]`).forEach(opt => { opt.disabled = isContracts; });
  if (setSegmentValue(gruppe, isContracts ? 'list' : this.currentView, { attr: ANSICHT_ATTR })) {
    moveSegmentThumb(gruppe);
  }
};

AuftragList.prototype.renderAuftraegeContent = function() {
  const container = document.getElementById('page-tab-content');
  if (!container) return;

  if (this.isCalendarView()) {
    container.innerHTML = '<div id="calendar-container"></div>';
    return;
  }

  container.innerHTML = `
    <div id="auftrag-table-wrapper">
      ${this.renderListView(this.activeTab === 'contracts' ? 'contracts' : 'auftraege')}
    </div>
  `;
};

AuftragList.prototype.destroyCashFlowCalendar = function() {
  this.cashFlowCalendar?.destroy();
  this.cashFlowCalendar = null;
};

AuftragList.prototype.switchView = async function(view) {
  if (this.activeTab === 'contracts' || this.currentView === view) return;

  this.destroyCashFlowCalendar();
  this.currentView = view;
  this.renderAuftraegeContent();
  this.syncWerkzeugleiste();

  if (view === 'calendar') {
    this._dragToScrollCleanup?.();
    this._dragToScrollCleanup = null;
    await this.initCashFlowCalendar();
    return;
  }

  this.initDragToScroll();
  await this.loadAuftraegeData();
};
