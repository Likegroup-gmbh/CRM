// AuftragListCore.js
// Kern-Klasse fuer die Auftrags-Liste
// Methoden werden via Prototype-Mixins aus Shell, Formatters, DataLoader, Renderers und Events hinzugefuegt

import { PaginationSystem } from '../../core/PaginationSystem.js';
import { AuftragCashFlowCalendar } from './AuftragCashFlowCalendar.js';
import { TableAnimationHelper } from '../../core/TableAnimationHelper.js';

export class AuftragList {
  constructor() {
    this.selectedAuftraege = new Set();
    this._boundEventListeners = new Set();
    this.boundFilterResetHandler = null;
    this.pagination = new PaginationSystem();
    this.contractsPagination = new PaginationSystem();
    this.currentView = 'list';
    this.activeTab = 'auftraege';
    this.cashFlowCalendar = null;
    this._auftragNewBound = false;
    this._globalEventsBound = false;
    this._inlineDatePickerCleanup = null;
    this._isAdmin = null;
    this._isKunde = null;
    this.isDragging = false;
    this.startX = 0;
    this.scrollLeft = 0;
    this.statusOptions = [
      { id: 'Beauftragt', name: 'Beauftragt' },
      { id: 'Abgeschlossen', name: 'Abgeschlossen' },
      { id: 'Storniert', name: 'Storniert' }
    ];
    this.dragScrollContainer = null;
    this._dragToScrollCleanup = null;

    this.searchQuery = '';
    this.contractsSearchQuery = '';
    this._searchDebounceTimer = null;
    this._contractsSearchDebounceTimer = null;
    this._shellRendered = false;
    this._tableLoadRequestId = 0;
    this.usesPagination = true;
  }

  get isAdmin() {
    if (this._isAdmin === null) {
      this._isAdmin = window.isAdmin();
    }
    return this._isAdmin;
  }

  get isKunde() {
    if (this._isKunde === null) {
      this._isKunde = window.isKunde();
    }
    return this._isKunde;
  }

  invalidateAdminCache() {
    this._isAdmin = null;
    this._isKunde = null;
  }

  _getSortField() {
    return 'angebotsnummer';
  }

  async init() {
    if (this._pendingTab) {
      this.activeTab = this._pendingTab;
      this._pendingTab = null;
    }

    if (this.usesPagination !== false) {
      this.pagination.init('pagination-auftrag', {
        itemsPerPage: 25,
        onPageChange: (page) => this.handlePageChange(page),
        onItemsPerPageChange: (limit, page) => this.handleItemsPerPageChange(limit, page),
        dynamicResize: true,
        tbodySelector: '#auftraege-table-body'
      });
    }

    try {
      window.bulkActionSystem?.registerList('auftrag', this);

      if (this.isKunde && window.supabase) {
        const { count } = await window.supabase
          .from('kunde_marke')
          .select('*', { count: 'exact', head: true })
          .eq('kunde_id', window.currentUser.id);
        this._kundeHasMultipleMarken = (count || 0) > 1;
      } else {
        this._kundeHasMultipleMarken = false;
      }

      await this.loadAndRender();
      this.bindEvents();
      this.refreshInactiveTabCount();
    } catch (error) {
      console.error('❌ AUFTRAGLIST: Fehler bei der Initialisierung:', error);
      window.ErrorHandler.handle(error, 'AuftragList.init');
    }
  }

  async loadAndRender() {
    try {
      if (!this._shellRendered) {
        await this.render();
        this.bindEvents();
      }

      if (this.isCalendarView()) return;

      const tbody = document.getElementById('auftraege-table-body');
      TableAnimationHelper.showLoadingOverlay(tbody);

      if (this.activeTab === 'contracts') {
        if (this.usesPagination !== false) {
          this.contractsPagination.init('pagination-auftrag', {
            itemsPerPage: 25,
            onPageChange: () => this.loadContractsData(),
            onItemsPerPageChange: () => this.loadContractsData(),
            dynamicResize: true,
            tbodySelector: '#auftraege-table-body'
          });
        }
        await this.loadContractsData();
        return;
      }

      await this.loadAuftraegeData();

    } catch (error) {
      console.error('❌ AUFTRAGLIST: Fehler beim Laden und Rendern:', error);
      const tbodyError = document.querySelector('.data-table tbody');
      TableAnimationHelper.hideLoadingOverlay(tbodyError);
      if (window.ErrorHandler?.handle) {
        window.ErrorHandler.handle(error, 'AuftragList.loadAndRender');
      }
    }
  }

  handlePageChange(page) {
    this.loadAuftraegeData();
  }

  handleItemsPerPageChange(limit, page) {
    this.loadAuftraegeData();
  }

  updateTabCount(tab, count) {
    const el = document.querySelector(`[data-tab-count="${tab}"]`);
    if (el) el.textContent = count ?? 0;
  }

  // Tab-Wechsel in der Liste: nur tbody + CSS-Klasse aktualisieren (kein DOM-Neuaufbau).
  // Aus dem Kalender heraus baut der Wechsel den Inhalt neu, „Aufträge“ kehrt in den Kalender zurück.
  async switchTab(tab) {
    if (this.activeTab === tab) return;

    const warKalender = this.isCalendarView();
    this.activeTab = tab;

    document.querySelectorAll('.auftrag-tabs .tab-button').forEach(btn => {
      const aktiv = btn.dataset.tab === tab;
      btn.classList.toggle('active', aktiv);
      btn.setAttribute('aria-selected', String(aktiv));
    });

    if (tab === 'contracts') {
      this.selectedAuftraege.clear();
      this.updateSelection();
    }

    if (warKalender !== this.isCalendarView()) {
      this.destroyCashFlowCalendar();
      this.renderAuftraegeContent();
      this.syncWerkzeugleiste();
      if (this.isCalendarView()) {
        this._dragToScrollCleanup?.();
        this._dragToScrollCleanup = null;
        await this.initCashFlowCalendar();
        return;
      }
      this.initDragToScroll();
    } else {
      this.syncWerkzeugleiste();
    }

    this.syncListHead(tab);
    const table = document.querySelector('#auftrag-table-container .data-table');
    if (table) {
      table.classList.toggle('contracts-table', tab === 'contracts');
    }

    // Alte Daten gedimmt lassen (wie bei Rechnungen), kein Loading-Text-Sprung
    const tbody = document.getElementById('auftraege-table-body');
    TableAnimationHelper.showLoadingOverlay(tbody);

    if (tab === 'contracts') {
      if (this.usesPagination !== false) {
        this.contractsPagination.init('pagination-auftrag', {
          itemsPerPage: 25,
          onPageChange: () => this.loadContractsData(),
          onItemsPerPageChange: () => this.loadContractsData(),
          dynamicResize: true,
          tbodySelector: '#auftraege-table-body'
        });
      }
      await this.loadContractsData();
    } else {
      if (this.usesPagination !== false) {
        this.pagination.init('pagination-auftrag', {
          itemsPerPage: 25,
          onPageChange: (page) => this.handlePageChange(page),
          onItemsPerPageChange: (limit, page) => this.handleItemsPerPageChange(limit, page),
          dynamicResize: true,
          tbodySelector: '#auftraege-table-body'
        });
      }
      await this.loadAuftraegeData();
    }
  }

  async initCashFlowCalendar() {
    const container = document.getElementById('calendar-container');
    if (!container) {
      console.error('❌ Calendar-Container nicht gefunden');
      return;
    }

    this.cashFlowCalendar = new AuftragCashFlowCalendar();
    await this.cashFlowCalendar.init(container, { eigeneLeiste: false });
  }

  showCreateForm() {
    window.navigateTo('/projekt-erstellen');
  }

  destroy() {
    this._shellRendered = false;
    this._werkzeugleisteAbort?.abort();
    this._werkzeugleisteAbort = null;
    this.destroyCashFlowCalendar();
    clearTimeout(this._searchDebounceTimer);
    clearTimeout(this._contractsSearchDebounceTimer);

    if (this.pagination) {
      this.pagination.destroy();
    }
    if (this.contractsPagination) {
      this.contractsPagination.destroy();
    }

    this._boundEventListeners.forEach(({ element, type, handler }) => {
      element.removeEventListener(type, handler);
    });
    this._boundEventListeners.clear();

    if (this._globalClickHandler) {
      document.removeEventListener('click', this._globalClickHandler);
      this._globalClickHandler = null;
    }
    if (this._globalChangeHandler) {
      document.removeEventListener('change', this._globalChangeHandler);
      this._globalChangeHandler = null;
    }
    if (this._globalFocusInHandler) {
      document.removeEventListener('focusin', this._globalFocusInHandler);
      this._globalFocusInHandler = null;
    }
    this.unbindTeilrechnungEvents?.();
    this.unbindAuftragsbestaetigungEvents?.();
    if (this._entityUpdatedHandler) {
      window.removeEventListener('entityUpdated', this._entityUpdatedHandler);
      this._entityUpdatedHandler = null;
    }
    if (this._inlineDatePickerCleanup) {
      this._inlineDatePickerCleanup();
      this._inlineDatePickerCleanup = null;
    }
    if (this._dragToScrollCleanup) {
      this._dragToScrollCleanup();
      this._dragToScrollCleanup = null;
    }

    this._globalEventsBound = false;
    this._auftragNewBound = false;
    this._isAdmin = null;

    if (this.boundFilterResetHandler) {
      document.removeEventListener('click', this.boundFilterResetHandler);
      this.boundFilterResetHandler = null;
    }
  }
}
