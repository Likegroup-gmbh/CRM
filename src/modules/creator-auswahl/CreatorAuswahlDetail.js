// CreatorAuswahlDetail.js
// Orchestrierung der Casting-Detailansicht. Filter, Events, Tabellen-UX,
// Zeilenaenderungen, Status und Bulk liegen als Prototype-Mixins daneben.

import { creatorAuswahlService } from './CreatorAuswahlService.js';
import { renderTabNavigation, STANDARD_REITER } from './sourcingTabs.js';
import {
  SOURCING_ANKER_SPALTEN,
  SOURCING_SPALTEN_LABELS,
  DEAKTIVIERTE_SPALTEN,
  ANKER_ALIASE
} from './sourcingSpaltenKatalog.js';
import { renderAddSection, renderCastingActions, renderCastingMenu, renderCastingSeitenAktionen, renderCastingViewTools, renderItemsTable, updateStickyHeights } from './castingTableRender.js';
import { CreatorAuswahlAddDrawer } from './CreatorAuswahlAddDrawer.js';
import { EntityCustomColumnsManager } from '../../core/customColumns/EntityCustomColumnsManager.js';
import { mitPlattformenDerEintraege } from './sourcingSpaltenSichtbarkeit.js';
import { verknuepfeOffeneEintraege, verknuepfungsText } from './castingCreatorVerknuepfung.js';
import { CastingVorschlagPanel } from './CastingVorschlagPanel.js';
import { castingDetailEventsMethods } from './CastingDetailEvents.js';
import { castingDetailFilterMethods } from './CastingDetailFilter.js';
import { castingDetailTableUxMethods } from './CastingDetailTableUx.js';
import { absorbCastingEdits, castingDetailRowActionsMethods } from './CastingDetailRowActions.js';
import { castingDetailProfilAbrufMethods } from './CastingDetailProfilAbruf.js';
import { castingDetailZeilenStatusMethods } from './CastingDetailZeilenStatus.js';
import { castingDetailLinksMethods } from './CastingDetailLinks.js';
import { castingDetailBulkMethods } from './CastingDetailBulk.js';
import { subscribeCastingRealtime } from './castingRealtime.js';
import { ladeIndikatorStand } from '../creator-anfrage/creatorAnfrageIndikator.js';
import { castingDetailQuickAddMethods } from './CastingDetailQuickAdd.js';
import { castingAddLeisteMethods } from './castingAddLeiste.js';
import { castingExcelImportMethods } from './castingExcelImport.js';
import { castingDetailSpaltenMethods } from './CastingDetailSpalten.js';
import { parseTeilbereiche } from './castingKategorien.js';
import { loadBewerbungen } from './bewerbungTab.js';
import { castingKategorienPflege } from './castingKategorienPflege.js';
import { KategorienMenue } from '../../core/table/KategorienMenue.js';
import { umschalteTabellenMenue } from '../../core/table/tabellenMenueKnopf.js';
import { castingDetailFreigabeMethods } from './CastingDetailFreigabe.js';
import { initFreigabeButtonsInRoot } from './castingFreigabeZelle.js';

export class CreatorAuswahlDetail {
  constructor() {
    this._boundEventListeners = new Set();
    this.root = null;
    this.chromeRoot = null;
    this.viewRoot = null;
    this.menuRoot = null;
    this.embedded = false;
    this.liste = null;
    this.items = [];
    this.isKunde = false;
    this.draggedItem = null;
    this.isDragging = false;
    this.startX = 0;
    this.scrollLeft = 0;
    this.hiddenColumns = [];
    this.kundenCallActive = false;
    this.activeTab = STANDARD_REITER;
    this.searchQuery = '';
    this.tableFilter = null;
    this.spaltenMenue = null;
    this.kategorienMenue = null;
    this.addDrawer = new CreatorAuswahlAddDrawer(this);
    this.vorschlagPanel = new CastingVorschlagPanel(this);
    this.selectedItems = new Set();
    this.customColumns = new EntityCustomColumnsManager({
      parentType: 'sourcing',
      parentTable: 'creator_auswahl',
      anchorColumns: SOURCING_ANKER_SPALTEN,
      anchorLabels: SOURCING_SPALTEN_LABELS,
      disabledAnchors: DEAKTIVIERTE_SPALTEN,
      anchorAliases: ANKER_ALIASE
    });
    this._customHeaderDragCleanup = null;
    this._customHeaderResizeCleanup = null;
  }

  _getRoot() {
    return this.root || window.content;
  }

  // Eingebettet liegen Aktionen (chromeRoot), Suche/Filter (viewRoot) und ⋯-Menü (menuRoot) außerhalb von root.
  _roots() {
    return [this._getRoot(), this.chromeRoot, this.viewRoot, this.menuRoot].filter(Boolean);
  }

  _q(selector) {
    for (const root of this._roots()) {
      const hit = root.querySelector(selector);
      if (hit) return hit;
    }
    return null;
  }

  _qq(selector) {
    return this._roots().flatMap(root => [...root.querySelectorAll(selector)]);
  }

  // In der Casting-Shell (standalone und embedded) scrollt .table-container selbst.
  _getHScrollTarget(fallback) {
    if (this.embedded || this._q('.casting-body')) return fallback;
    return document.querySelector('.main-wrapper') || fallback;
  }

  // --- Init & Lifecycle ---

  // Stufen-Fetch für init und den Produktions-Prefetch.
  // Stufe 1 braucht nur die listeId, Stufe 2 die liste bzw. die items.
  async _fetchDataStages(listeId) {
    const [liste, items] = await Promise.all([
      creatorAuswahlService.getListeById(listeId),
      creatorAuswahlService.getItems(listeId),
      this.customColumns.init(listeId)
    ]);
    await this.customColumns.loadValues(items.map(i => i.id));
    return { liste, items };
  }

  /** Kategorien des Castings in Anzeigereihenfolge (creator_auswahl.teilbereich). */
  getTeilbereiche() {
    return parseTeilbereiche(this.liste?.teilbereich);
  }

  zeigeKategorienMenue(button) {
    umschalteTabellenMenue(this, 'kategorienMenue', () => new KategorienMenue({
      pflege: castingKategorienPflege(this),
      onGeaendert: () => this.rerenderTable()
    }), button);
  }

  async init(listeId, { root, chromeRoot, viewRoot, menuRoot, embedded, prefetched } = {}) {
    // Die Standalone-Route nutzt eine Singleton-Instanz: ohne Reset waere jedes
    // destroy() nach dem ersten Verlassen ein No-op.
    this._tornDown = false;
    const lauf = this._initLauf = (this._initLauf || 0) + 1;
    // destroy() oder ein neueres init() kann waehrend jedes await kommen
    // (Tab- oder Seitenwechsel). Danach nichts mehr binden, sonst haengen
    // Scrollbar und Listener an body.
    const veraltet = () => this._tornDown || this._initLauf !== lauf;
    this.listeId = listeId;
    this.root = root || window.content;
    this.chromeRoot = chromeRoot || null;
    this.viewRoot = viewRoot || null;
    this.menuRoot = menuRoot || null;
    this.embedded = !!embedded;
    this.isKunde = window.isKunde();
    this.searchQuery = '';
    this.tableFilter?.destroy();
    this.tableFilter = null;

    if (!this.embedded && this.isKunde) {
      const quickMenuContainer = document.getElementById('quick-menu-container');
      if (quickMenuContainer) quickMenuContainer.style.display = 'none';
    }

    try {
      const { liste, items } = prefetched || await this._fetchDataStages(listeId);
      if (veraltet()) return;
      this.liste = liste;
      this.items = items;
      const [bewerbungen, anfrageStand] = await Promise.all([
        this.isKunde ? [] : loadBewerbungen(listeId),
        ladeIndikatorStand(this),
        this._ladeFreigegebeneCreatorIds(),
        this.vorschlagPanel.vorladen(listeId)
      ]);
      if (veraltet()) return;
      this.bewerbungen = bewerbungen;
      this.anfrageStand = anfrageStand;

      this.loadColumnVisibilitySettings();

      if (!this.embedded && window.breadcrumbSystem && this.liste) {
        window.breadcrumbSystem.updateDetailLabel(this.liste.name);
      }

      if (this.items.length === 0 && !this.getTeilbereiche().length && !this.isKunde && this._canSourcing('create')) {
        await this.addDrawer.createInitialEmptyRow();
        if (veraltet()) return;
      }

      if (!this.embedded) window.setHeadline('');
      await this.render();
      if (veraltet()) return;
      this.bindEvents();
      this._subscribeRealtime();
      this._verknuepfeBekannteCreator(veraltet);
    } catch (error) {
      console.error('Fehler beim Laden:', error);
      if (veraltet()) return;
      const rootEl = this._getRoot();
      if (rootEl) {
        rootEl.innerHTML = `
          <div class="error-message">
            <p>Fehler beim Laden der Casting-Liste</p>
          </div>
        `;
      }
    }
  }

  // Einträge und eigene Spalten, die Kunde oder Team woanders speichern.
  // Eigener Cleanup: bindEvents leert _boundEventListeners bei jedem Neuzeichnen.
  _subscribeRealtime() {
    this._unsubscribeRealtime();
    const listeId = this.listeId;
    this._realtimeCleanup = subscribeCastingRealtime(this, {
      loadItems: () => creatorAuswahlService.getItems(listeId)
    });
  }

  async reloadAnfrageStand() {
    this.anfrageStand = await ladeIndikatorStand(this);
    this.rerenderTable();
  }

  _unsubscribeRealtime() {
    this._realtimeCleanup?.();
    this._realtimeCleanup = null;
  }

  destroy() {
    if (this._tornDown) return;
    this._tornDown = true;
    this._unsubscribeRealtime();
    this.spaltenMenue?.destroy();
    this.spaltenMenue = null;
    this.kategorienMenue?.destroy();
    this.kategorienMenue = null;
    this.tableFilter?.destroy();
    this._boundEventListeners.forEach(cleanup => cleanup());
    this._boundEventListeners.clear();
    this.addDrawer.remove();
    this.selectedItems.clear();

    this.vorschlagPanel?.unmount?.();

    this._selectionAbort?.abort();
    this.selectionBar?.destroy();
    this.closePillDropdown();

    if (this.cleanupFloatingScrollbar) {
      this.cleanupFloatingScrollbar();
      this.cleanupFloatingScrollbar = null;
    }

    const container = this._q('.table-container');
    if (container && this._dragMouseDown) {
      container.removeEventListener('mousedown', this._dragMouseDown);
      document.removeEventListener('mousemove', this._dragMouseMove);
      document.removeEventListener('mouseup', this._dragMouseUp);
    }
  }

  // --- Rendering ---

  // Bestehende Zeilen ohne creator_id: gleicher Handle wie ein Creator
  // setzt die Verknuepfung, damit der Punkt am Bild gruen wird.
  // Laeuft nach dem ersten Render; neu gezeichnet wird nur bei Treffern.
  async _verknuepfeBekannteCreator(veraltet = () => false) {
    if (this.isKunde || !this._canSourcing('edit')) return;
    try {
      const links = await verknuepfeOffeneEintraege(
        this.items,
        (id, updates) => creatorAuswahlService.updateItem(id, updates)
      );
      if (!links.length || veraltet()) return;
      this.rerenderTable();
      window.toastSystem?.show(verknuepfungsText(links), 'success');
    } catch (error) {
      console.error('Creator-Verknüpfung fehlgeschlagen:', error);
    }
  }

  // Zentrale Capability-Abfrage fuer diese View: Investor (Klasse Finanzen) ist
  // intern (isKunde=false), aber sourcing.create/edit/delete sind false.
  _canSourcing(verb) {
    return window.permissionSystem?.can('sourcing', verb) ?? false;
  }

  getRenderContext() {
    const can = (verb) => this._canSourcing(verb);
    const canCreate = can('create');
    return {
      items: this.getFilteredItems(),
      hasAnyItems: this.getDisplayItems().length > 0,
      activeTab: this.activeTab,
      searchQuery: this.searchQuery,
      filterActive: this.hasColumnFilters(),
      dragDisabled: !(this.tableFilter?.isManualSort() ?? true),
      filterToggleHtml: this.tableFilter?.renderToggle() || '',
      tabCounts: this.getTabCounts(),
      bewerbungen: this.bewerbungen || [],
      anfrageStand: this.anfrageStand || {},
      liste: this.liste,
      isKunde: this.isKunde,
      canCreate,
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
      customManager: this.customColumns,
      actionsOnly: this.embedded,
      // Eigene Werkzeugleiste und Topbar des Produktionsflows: Teilen und Spalten als Buttons
      imFlow: this._imFlow(),
      addLeisteOffen: this._addLeisteOffen()
    };
  }

  async render() {
    this.syncTableFilter();
    const ctx = this.getRenderContext();
    const rootEl = this._getRoot();
    if (!rootEl) return;
    const table = this.tableFilter.renderLayout(renderItemsTable(ctx));

    if (this.embedded && this.chromeRoot) {
      if (this.viewRoot) {
        this.viewRoot.innerHTML = renderCastingViewTools(ctx);
        this.chromeRoot.innerHTML = renderCastingActions(ctx) + (this.menuRoot ? '' : renderCastingMenu(ctx));
        if (this.menuRoot) this.menuRoot.innerHTML = renderCastingSeitenAktionen(ctx) + renderCastingMenu(ctx);
      } else {
        this.chromeRoot.innerHTML = renderAddSection(ctx);
      }
      rootEl.innerHTML = `
        <div class="casting-body">${table}</div>
        <div class="casting-sticky-foot">${renderTabNavigation(ctx)}</div>
      `;
    } else {
      rootEl.innerHTML = `
        <div class="casting-page">
          <div class="casting-sticky-head">${renderAddSection(ctx)}</div>
          <div class="casting-body">${table}</div>
          <div class="casting-sticky-foot">${renderTabNavigation(ctx)}</div>
        </div>
      `;
    }
    this.tableFilter.mount({
      root: rootEl,
      toggleRoot: this.viewRoot || this.chromeRoot,
      onChange: () => this.rerenderTable()
    });
    // Eigene Vorschlag-Zeilen ueber der Liste (nie fuer Kunden/Gaeste)
    this.vorschlagPanel?.mount?.();
    initFreigabeButtonsInRoot(rootEl);
    updateStickyHeights(this._getRoot());

    if (!this.isKunde && this._canSourcing('edit')) {
      this.renderBulkBar();
    }
  }

  rerenderTable(movedItemIds = []) {
    const tableContainer = this._q('.table-container');
    if (tableContainer) {
      absorbCastingEdits(this, tableContainer);
      tableContainer.outerHTML = renderItemsTable(this.getRenderContext());
      initFreigabeButtonsInRoot(this._getRoot());
      this.bindEvents();
      updateStickyHeights(this._getRoot());
      this.updateTabCounts();

      movedItemIds.forEach(id => {
        const row = this._q(`.item-row[data-item-id="${id}"]`);
        if (row) {
          row.classList.add('kategorie-moving-in');
          row.addEventListener('animationend', () => row.classList.remove('kategorie-moving-in'), { once: true });
        }
      });
    }
  }
}

Object.assign(
  CreatorAuswahlDetail.prototype,
  castingDetailFilterMethods,
  castingDetailEventsMethods,
  castingDetailTableUxMethods,
  castingDetailRowActionsMethods,
  castingDetailProfilAbrufMethods,
  castingDetailZeilenStatusMethods,
  castingDetailLinksMethods,
  castingDetailBulkMethods,
  castingDetailQuickAddMethods,
  castingAddLeisteMethods,
  castingExcelImportMethods,
  castingDetailSpaltenMethods,
  castingDetailFreigabeMethods
);

export const creatorAuswahlDetail = new CreatorAuswahlDetail();
