// AuftragCashFlowCalendar.js (ES6-Modul)
// Cash Flow Kalender-Ansicht für Aufträge mit monatlicher Übersicht.
// Filter und Export sitzen in der Werkzeugleiste der Seite (AuftragListShell.js), der Kalender bindet sie nur.
// Markup: cashFlowKalenderRender.js, Scrollen: cashFlowKalenderScroll.js, Export: cashFlowKalenderExport.js.

import { filterDropdown, ZONEN_FILTER_TOGGLE } from '../../core/filters/FilterDropdown.js';
import { modularFilterSystem as filterSystem } from '../../core/filters/ModularFilterSystem.js';
import { getInvoiceDisplayDate, isInvoiceOverdue } from './logic/InvoiceDisplayDate.js';
import { isTestUnternehmen } from '../../core/budget/testunternehmen.js';
import { verteilungsStand } from '../../core/budget/teilrechnungVerteilung.js';
import { installCashFlowRender } from './cashFlowKalenderRender.js';
import { installCashFlowScroll } from './cashFlowKalenderScroll.js';
import { installCashFlowExport } from './cashFlowKalenderExport.js';

// Höchster Status gewinnt die Farbe des Monatsfelds
const STATUS_PRIORITY = { pending: 1, invoiced: 2, paid: 3, overdue: 4 };

export class AuftragCashFlowCalendar {
  constructor() {
    this.currentYear = new Date().getFullYear();
    this.auftraege = [];
    this.groupedData = [];
    this.container = null;
    this.months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
    this.currentFilters = {};
    this._floatingResizeObserver = null;
    this._floatingAbortController = null;
  }

  /** `eigeneLeiste: false`: Filter und Export stellt die Werkzeugleiste des Aufrufers (Aufträge-Seite). */
  async init(container, { eigeneLeiste = true } = {}) {
    this.container = container;
    this.eigeneLeiste = eigeneLeiste;
    this.currentFilters = { ...(filterSystem.getFilters('auftrag_cashflow') || {}) };

    await this.loadData();
    this.refresh();
    this.bindContainerEvents();
    if (!eigeneLeiste) {
      this.bindExportEvents();
      await this.initializeFilterBar();
    }
  }

  async loadData() {
    try {
      if (!window.supabase) {
        this.auftraege = [];
        return;
      }

      let query = window.supabase
        .from('auftrag')
        .select(`
          *,
          unternehmen:unternehmen_id(id, firmenname, internes_kuerzel, logo_url, ist_test),
          marke:marke_id(id, markenname, logo_url),
          teilrechnungen:auftrag_teilrechnung(id, position, nettobetrag, ust_betrag, bruttobetrag, re_nr, re_faelligkeit, erwarteter_monat_zahlungseingang, rechnung_gestellt, rechnung_gestellt_am, ueberwiesen, ueberwiesen_am)
        `);

      if (this.currentFilters.unternehmen_id) {
        query = query.eq('unternehmen_id', this.currentFilters.unternehmen_id);
      }
      if (this.currentFilters.marke_id) {
        query = query.eq('marke_id', this.currentFilters.marke_id);
      }

      query = query.order('unternehmen_id', { ascending: true })
                   .order('marke_id', { ascending: true });

      // Seitenweise laden: PostgREST kappt still bei 1000 Zeilen.
      const pageSize = 1000;
      const data = [];
      let from = 0;
      while (true) {
        const { data: page, error } = await query.range(from, from + pageSize - 1);
        if (error) {
          console.error('❌ Fehler beim Laden der Cash Flow Daten:', error);
          this.auftraege = [];
          return;
        }
        data.push(...(page || []));
        if ((page || []).length < pageSize) break;
        from += pageSize;
      }

      this.auftraege = data.filter((a) => !isTestUnternehmen(a.unternehmen));
      this.groupData();
    } catch (error) {
      console.error('❌ Fehler beim Laden:', error);
      this.auftraege = [];
    }
  }

  // Gruppiere Daten nach Unternehmen > Marke
  groupData() {
    const grouped = new Map();

    this.auftraege.forEach(auftrag => {
      const key = `${auftrag.unternehmen?.id || 'unbekannt'}-${auftrag.marke?.id || 'unbekannt'}`;

      if (!grouped.has(key)) {
        grouped.set(key, {
          unternehmen: auftrag.unternehmen,
          marke: auftrag.marke,
          auftraege: [],
          nichtVerteilt: 0,
          months: Array(12).fill(null).map(() => ({
            auftraege: [], total: 0, totalUst: 0, totalBrutto: 0, status: null
          }))
        });
      }

      const group = grouped.get(key);
      group.auftraege.push(auftrag);
      if (auftrag.teilrechnungen?.length) {
        group.nichtVerteilt += verteilungsStand(auftrag.nettobetrag, auftrag.teilrechnungen).offen;
      }
      this.assignToMonths(auftrag, group.months);
    });

    this.groupedData = Array.from(grouped.values());
    this.groupedData.sort((a, b) => {
      const unternehmenA = a.unternehmen?.firmenname || '';
      const unternehmenB = b.unternehmen?.firmenname || '';
      if (unternehmenA !== unternehmenB) return unternehmenA.localeCompare(unternehmenB);
      return (a.marke?.markenname || '').localeCompare(b.marke?.markenname || '');
    });

    const byName = (a, b) => (a.auftragsname || '').localeCompare(b.auftragsname || '');
    this.groupedData.forEach(group => {
      group.auftraege.sort(byName);
      group.months.forEach(month => month.auftraege.sort(byName));
    });
  }

  // Ordne Auftrag (über seine Teilrechnungen) zu Monaten zu
  assignToMonths(auftrag, months) {
    const teilrechnungen = auftrag.teilrechnungen?.length
      ? auftrag.teilrechnungen
      : [{
          id: null,
          position: 1,
          nettobetrag: auftrag.nettobetrag,
          ust_betrag: auftrag.ust_betrag,
          bruttobetrag: auftrag.bruttobetrag,
          re_nr: auftrag.re_nr,
          re_faelligkeit: auftrag.re_faelligkeit,
          erwarteter_monat_zahlungseingang: auftrag.erwarteter_monat_zahlungseingang,
          rechnung_gestellt: auftrag.rechnung_gestellt,
          rechnung_gestellt_am: auftrag.rechnung_gestellt_am,
          ueberwiesen: auftrag.ueberwiesen,
          ueberwiesen_am: auftrag.ueberwiesen_am
        }];

    for (const tr of teilrechnungen) {
      const { date: anzeigeDatum, status } = getInvoiceDisplayDate(tr);
      if (!anzeigeDatum || anzeigeDatum.getFullYear() !== this.currentYear) continue;

      const anzeigeStatus = isInvoiceOverdue(tr) ? 'overdue' : status;
      const betrag = parseFloat(tr.nettobetrag) || 0;
      const ustBetrag = parseFloat(tr.ust_betrag) || 0;
      const bruttoBetrag = parseFloat(tr.bruttobetrag) || 0;
      const month = months[anzeigeDatum.getMonth()];
      const entryId = `${auftrag.id}-${tr.id || 'legacy'}`;

      if (!month.auftraege.some(a => a.entryId === entryId)) {
        month.auftraege.push({
          entryId,
          id: auftrag.id,
          trId: tr.id,
          auftragsname: auftrag.auftragsname,
          betrag,
          ustBetrag,
          bruttoBetrag,
          status: anzeigeStatus,
          datum: anzeigeDatum,
          position: tr.position,
          reNr: tr.re_nr,
          rechnung_gestellt: tr.rechnung_gestellt,
          rechnung_gestellt_am: tr.rechnung_gestellt_am,
          ueberwiesen: tr.ueberwiesen,
          ueberwiesen_am: tr.ueberwiesen_am
        });
        month.total += betrag;
        month.totalUst += ustBetrag;
        month.totalBrutto += bruttoBetrag;
      }

      if ((STATUS_PRIORITY[anzeigeStatus] || 0) > (STATUS_PRIORITY[month.status] || 0)) {
        month.status = anzeigeStatus;
      }
    }
  }

  // Nicht verteilter Netto-Rest hat keinen Termin und zaehlt daher unabhaengig vom Jahr.
  showNichtVerteilt() {
    return Boolean(window.isAdmin?.());
  }

  sumNichtVerteilt() {
    return this.groupedData.reduce((sum, group) => sum + (group.nichtVerteilt || 0), 0);
  }

  // Summen je Monat plus Jahressumme fuer ein Betragsfeld der Monatszellen
  sumMonths(field) {
    const monthTotals = Array(12).fill(0);
    let grandTotal = 0;
    this.groupedData.forEach(group => {
      group.months.forEach((month, i) => {
        const value = month[field] || 0;
        monthTotals[i] += value;
        grandTotal += value;
      });
    });
    return { monthTotals, grandTotal };
  }

  /** Neu zeichnen und Scrollhilfen (bei eigener Leiste auch Filter und Export) an das neue Markup hängen. */
  refresh() {
    this.render();
    this.initFloatingScrollbar();
    this.bindDragToScroll();
    if (this.eigeneLeiste) {
      this.bindExportEvents();
      this.initializeFilterBar();
    }
  }

  async setYear(year) {
    if (!Number.isFinite(year) || year === this.currentYear) return;
    this.currentYear = year;
    await this.loadData();
    this.refresh();
  }

  // Delegiert am Container: überlebt jedes refresh()
  bindContainerEvents() {
    if (!this.container || this._containerAbort) return;
    this._containerAbort = new AbortController();
    const { signal } = this._containerAbort;

    this.container.addEventListener('click', (e) => {
      const nav = e.target.closest('[data-cf-jahr]');
      if (nav) {
        const wert = nav.dataset.cfJahr;
        this.setYear(wert === 'heute' ? new Date().getFullYear() : this.currentYear + Number(wert));
        return;
      }
      const cell = e.target.closest('.cash-flow-cell[data-group]');
      if (cell) this.showCellDetails(Number(cell.dataset.group), Number(cell.dataset.month));
    }, { signal });

    this.container.addEventListener('change', (e) => {
      if (e.target.id === 'cash-flow-year-select') this.setYear(parseInt(e.target.value, 10));
    }, { signal });
  }

  async showCellDetails(groupIndex, monthIndex) {
    const group = this.groupedData[groupIndex];
    const month = group?.months[monthIndex];
    if (!month || month.auftraege.length === 0) return;

    try {
      const entries = [...month.auftraege].sort((a, b) => {
        const nameComp = (a.auftragsname || '').localeCompare(b.auftragsname || '');
        if (nameComp !== 0) return nameComp;
        return (a.position || 1) - (b.position || 1);
      });

      const { CashFlowDetailsDrawer } = await import('./CashFlowDetailsDrawer.js');
      const drawer = new CashFlowDetailsDrawer();
      await drawer.open(
        entries,
        group.unternehmen?.firmenname || 'Unbekannt',
        group.marke?.markenname || '',
        this.months[monthIndex],
        this.currentYear
      );
    } catch (error) {
      console.error('❌ Fehler beim Öffnen des Details-Drawers:', error);
    }
  }

  formatCurrency(value) {
    if (!value || value === 0) return '';
    return new Intl.NumberFormat('de-DE', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value);
  }

  async initializeFilterBar() {
    const filterContainer = this.container?.querySelector('#filter-dropdown-container-cashflow')
      || document.getElementById('filter-dropdown-container-cashflow');
    if (!filterContainer) return;
    await filterDropdown.init('auftrag_cashflow', filterContainer, {
      ...ZONEN_FILTER_TOGGLE,
      onFilterApply: (filters) => this.applyFilters(filters),
      onFilterReset: () => this.applyFilters({})
    });
  }

  async applyFilters(filters) {
    this.currentFilters = filters || {};
    await this.loadData();
    this.refresh();
  }

  destroy() {
    this._containerAbort?.abort();
    this._containerAbort = null;
    this.destroyScroll();
    if (this.container) this.container.innerHTML = '';
    this.container = null;
    this.auftraege = [];
    this.groupedData = [];
  }
}

installCashFlowRender(AuftragCashFlowCalendar.prototype);
installCashFlowScroll(AuftragCashFlowCalendar.prototype);
installCashFlowExport(AuftragCashFlowCalendar.prototype);
