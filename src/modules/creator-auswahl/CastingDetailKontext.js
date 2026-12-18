// CastingDetailKontext.js
// Render-Kontext der Casting-Tabelle (Prototype-Mixin von CreatorAuswahlDetail).
// Der Zeilen-Kontext reicht fuer einzelne Zeilen; Filter und Reiter-Zaehler
// rechnet nur der volle Kontext, und zwar einmal pro Render.

import { mitPlattformenDerEintraege } from './sourcingSpaltenSichtbarkeit.js';
import { hatEigeneReihenfolge, spaltenfolgeFuerKontext } from './sourcingSpaltenfolge.js';
import { renderSnapshot } from '../../core/customColumns/customColumnsRenderSnapshot.js';

/** Was renderItemRow braucht: Rechte, Spalten, Liste. Ohne Items, Filter und Zaehler. */
export function getZeilenKontext() {
  const can = (verb) => this._canSourcing(verb);
  const ctx = {
    activeTab: this.activeTab,
    searchQuery: this.searchQuery,
    dragDisabled: !(this.tableFilter?.isManualSort() ?? true),
    bewerbungen: this.bewerbungen || [],
    anfrageStand: this.anfrageStand || {},
    liste: this.liste,
    isKunde: this.isKunde,
    canCreate: can('create'),
    canEdit: can('edit'),
    canDelete: can('delete'),
    canCreateKooperation: this._canCreateKooperation(),
    freigegebeneCreatorIds: this.freigegebeneCreatorIds,
    freigabeLaeuft: this._freigabeLaeuft,
    gastReadonly: window.isGastReadonly?.() || false,
    hiddenColumns: mitPlattformenDerEintraege(this.hiddenColumns, this.items),
    columnOrder: Array.isArray(this.liste?.column_order) ? this.liste.column_order : null,
    kundenCallActive: this.kundenCallActive,
    teilbereiche: this.getTeilbereiche(),
    customManager: renderSnapshot(this.customColumns),
    actionsOnly: this.embedded,
    // Eigene Werkzeugleiste und Topbar des Produktionsflows: Teilen und Spalten als Buttons
    imFlow: this._imFlow(),
    addLeisteOffen: this._addLeisteOffen()
  };
  ctx.spaltenfolge = hatEigeneReihenfolge(ctx.columnOrder) ? spaltenfolgeFuerKontext(ctx) : null;
  return ctx;
}

export function getRenderContext() {
  const base = this.getBaseFilteredItems();
  return {
    ...this.getZeilenKontext(),
    items: this.getFilteredItems(base),
    hasAnyItems: this.items.length > 0 || this.getVorschlagItems().length > 0,
    filterActive: this.hasColumnFilters(),
    filterToggleHtml: this.tableFilter?.renderToggle() || '',
    tabCounts: this.getTabCounts(base)
  };
}

export const castingDetailKontextMethods = {
  getZeilenKontext,
  getRenderContext
};
