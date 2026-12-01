// VideoBrowser.js
// Controller des Videos-Tabs (Produktion → Videos): Spaltenbrowser mit vier Ebenen
// (Kooperation → Video/Story → Ordner → Datei), Pfadleiste, Detailbereich, Upload-Zone,
// Kommentare mit Timecode. Weitere Darstellungen: Showcase (Grid der Finalen Versionen), Kalender
// (Posting-Daten) und Übersicht (je Creator), umschaltbar oben im Tab (videoBrowserView.js).
//
// Zustand: Auswahl (URL: ?k=&v=&f=&i=), Baum aus videoBrowserLogic.buildTree.
// Rechte nur über canFeature/Features (videoTeamSicht, mediaUpload, skriptKommentieren).
// Events, Kommentare, Titel, Aktionen und Uploads liegen in eigenen Modulen (videoBrowser*.js),
// Layout und Detailbereich als Mixins (videoBrowserLayout.js, videoBrowserDetailRender.js).

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { loadVideoBrowserData } from './VideoBrowserAdapter.js';
import { createMotion } from './videoBrowserMotion.js';
import { stopWarming } from './videoBrowserMedia.js';
import { createUploader } from './VideoBrowserUpload.js';
import {
  EMPTY_SELECTION,
  SELECTION_KEYS,
  buildTree,
  cssEscape,
  ersterOffenerInhalt,
  resolveSelection,
  selectionEquals,
  selectionFromSearch,
  validateSelection,
  withAutoItem
} from './videoBrowserLogic.js';
import { renderPath } from './videoBrowserRender.js';
import { bindEvents } from './videoBrowserEvents.js';
import { initKoopState, revealKoop, scrollSelectedKoop } from './videoBrowserKoopState.js';
import { defaultTab } from './videoBrowserTabs.js';
import { currentUploads, uploadChanged, uploadSettled, uploadsAdded } from './videoBrowserUploadState.js';
import { bindLiveUpdates } from './videoBrowserLive.js';
import { rohZuruecksetzen } from './videoBrowserRoh.js';
import { installLayout } from './videoBrowserLayout.js';
import { installDetailRender } from './videoBrowserDetailRender.js';
import {
  destroyView,
  initView,
  mountView,
  refreshView,
  setView,
  syncViewUrl,
  viewSectionsHtml,
  viewToolbarHtml,
  writeUrl
} from './videoBrowserView.js';

export function clearVideoBrowserUrl() {
  writeUrl(EMPTY_SELECTION);
}

class VideoBrowser {
  constructor(detail, pane) {
    this.detail = detail;
    this.pane = pane;
    this.team = !!window.canFeature?.('videoTeamSicht');
    this.canUpload = !!window.canFeature?.('mediaUpload') && this.team;
    // Caption schreibt nur die Team-Sicht. Kunden sehen sie, die Denylist
    // im Kooperationstab sperrt dasselbe Feld für sie.
    this.canEditCaption = this.team;
    this.captionEdit = null;
    this.captionOpen = new Set();
    this.canComment = !!window.canFeature?.('skriptKommentieren') && !window.isGastReadonly?.();
    this.canDownload = !!window.canFeature?.('mediaDownload');
    this.raw = null;
    this.tree = { kooperationen: [] };
    this.sel = { ...EMPTY_SELECTION };
    this.drafts = {};
    this.uploads = new Map();
    this.player = null;
    this.renaming = null;
    this.renamingFile = null;
    this.focusPending = null;
    this.destroyed = false;
    this.cleanups = [];
    // Gewählter Tab im Detail gilt global, nicht je Datei
    this.detailTab = defaultTab(this.team);
    // Tag-Filter der Inhalte-Spalte: { folderId, value } oder null (gilt für einen Ordner)
    this.filter = null;
    // Spalte 0 bei Alle Linien: Gruppierung (creator | linie) und eingeklappte Gruppenköpfe
    this.koopGroup = 'creator';
    this.collapsed = new Set();
    // Rohmaterial (Team): eingeklappte Unterordner, markierte Dateien, offenes "Neuer Ordner"-Feld
    // ({ koopId, parent }) und das Ziel-Menü der Verschieben-Leiste (videoBrowserRoh.js)
    this.rohZu = new Set();
    this.rohAuswahl = new Set();
    this.rohNeu = null;
    this.rohMenu = false;
    // Letzte Position des Players, damit ein Teil-Render den Zeitstempel nicht auf 0 zurücksetzt
    this._lastTime = 0;
    this._shownKey = null;
    this.tagField = null;
    this.undoGen = 0;
  }

  /** Toast; mit `options.action = { label, onClick }` bekommt er eine Schaltfläche (z. B. Rückgängig). */
  toast(type, text, options) {
    if (options) window.toastSystem?.show?.(text, type, undefined, options);
    else window.toastSystem?.show?.(text, type);
  }

  /* ---- Lebenszyklus ---- */

  async mount() {
    await this._load();
    if (this.destroyed) return;

    if (!this.tree.kooperationen.length) {
      this._setLinienWidth(null);
      this.pane.innerHTML = renderEmptyState({
        icon: 'video',
        title: 'Keine Videos vorhanden',
        text: 'In diesem Bereich gibt es noch keine Kooperationen mit Videos.'
      });
      return;
    }

    this.sel = validateSelection(selectionFromSearch(window.location.search), this.tree);
    initKoopState(this);
    // Deep Link oder Reload: die gewählte Kooperation liegt nie in einer eingeklappten Gruppe
    revealKoop(this, this.sel.kooperationId);
    initView(this);
    this._buildShell();
    this.motion = createMotion(this.root);
    mountView(this);
    this.uploader = createUploader({
      onAdded: (list) => uploadsAdded(this, list),
      onChange: (patch) => uploadChanged(this, patch),
      onSettled: (info) => uploadSettled(this, info),
      toast: (type, text) => this.toast(type, text)
    });
    bindEvents(this);
    bindLiveUpdates(this);
    this._render({ fromDepth: 0, detailAnimate: true });
    this._fit();
    this._syncUrl();
    scrollSelectedKoop(this);
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this._warmTimer);
    this._warmGen = (this._warmGen || 0) + 1;
    stopWarming();
    this._destroyPlayer();
    this._captionRO?.disconnect();
    clearTimeout(this._captionSavedTimer);
    clearTimeout(this._captionCopiedTimer);
    destroyView(this);
    this.uploader?.destroy();
    this.motion?.destroy();
    this.cleanups.forEach(fn => fn());
    this.cleanups = [];
    this.pane.innerHTML = '';
  }

  async _load() {
    const d = this.detail;
    this.raw = await loadVideoBrowserData({
      kampagneId: d.kampagneId,
      produktionId: d.produktionId || null,
      briefingId: this._linieId(),
      linien: d.linien || [],
      team: this.team
    });
    this.tree = buildTree(this.raw, { team: this.team });
  }

  _linieId() {
    const d = this.detail;
    if (!d?.linien?.length) return null;
    return d.linieAlle ? null : (d.linieId || null);
  }

  async reload({ detailAnimate = false } = {}) {
    const before = this.sel;
    await this._load();
    if (this.destroyed) return;
    this.sel = validateSelection(before, this.tree);
    if (!selectionEquals(before, this.sel)) this._syncUrl();
    // Dieselbe Datei bleibt stehen: nur Kopf, Leiste und Tabs werden ersetzt, der Player läuft weiter
    this._render({ restoreFocus: false, patch: true, detailAnimate });
    refreshView(this);
  }

  /* ---- Gerüst ---- */

  _buildShell() {
    this.pane.innerHTML = `
      <div class="vb" data-vb data-vb-view="${this.view}">
        ${viewToolbarHtml(this)}
        <nav class="vb-path" data-vb-path aria-label="Pfad"></nav>
        <div class="vb-main">
          <div class="vb-cols" data-vb-cols></div>
          <section class="vb-detail" data-vb-detail aria-labelledby="vb-detail-heading" aria-live="polite">
            <h3 class="vb-visually-hidden" id="vb-detail-heading">Details</h3>
            <div class="vb-detail__inner" data-vb-detail-inner></div>
          </section>
        </div>
        ${viewSectionsHtml(this)}
      </div>`;
    this.root = this.pane.querySelector('[data-vb]');
    this.pathEl = this.root.querySelector('[data-vb-path]');
    this.colsEl = this.root.querySelector('[data-vb-cols]');
    this.detailEl = this.root.querySelector('[data-vb-detail]');
    this.detailInner = this.root.querySelector('[data-vb-detail-inner]');
  }

  _ctx() {
    const resolved = resolveSelection(this.tree, this.sel);
    return {
      tree: this.tree,
      sel: this.sel,
      resolved,
      team: this.team,
      canUpload: this.canUpload,
      canEditCaption: this.canEditCaption,
      captionOpen: this.captionOpen,
      canComment: this.canComment,
      canDownload: this.canDownload,
      drafts: this.drafts,
      detailTab: this.detailTab,
      filter: this.filter,
      tagCatalog: this.raw?.tagTypen || [],
      uploads: currentUploads(this, resolved),
      produktionTitel: this.detail.lineTitle || this.detail.produktion?.name || '',
      produktionId: this.detail.produktionId || null,
      zeigeLinie: this._zeigeLinie(),
      koopGroup: this.koopGroup,
      collapsed: this.collapsed,
      roh: { zu: this.rohZu, auswahl: this.rohAuswahl, neu: this.rohNeu, menu: this.rohMenu },
      hatOffenes: !!ersterOffenerInhalt(this.tree)
    };
  }

  /** Mehrere Linien gleichzeitig sichtbar (Alle Linien): dann gibt es Gruppenköpfe in Spalte 0. */
  _zeigeLinie() {
    return !!(this.detail.linien?.length > 1 && this.detail.linieAlle);
  }

  /* ---- Rendern ---- */

  /**
   * @param {{ fromDepth?: number|null, detailAnimate?: boolean,
   *           cols?: boolean, detail?: boolean, restoreFocus?: boolean, patch?: boolean }} opts
   * fromDepth: ab dieser Spaltentiefe wird animiert (null = gar nicht).
   * patch: zeigt der Detailbereich schon diese Datei, werden nur seine Regionen ersetzt.
   */
  _render({ fromDepth = null, detailAnimate = false, cols = true, detail = true, restoreFocus = true, patch = false } = {}) {
    const ctx = this._ctx();

    this.pathEl.innerHTML = renderPath(ctx);
    if (cols) this._renderColumns(ctx, { fromDepth });
    if (detail) {
      if (patch && this._canPatch(ctx)) this._patchDetail(ctx);
      else this._renderDetail(ctx, { animate: detailAnimate });
    }
    this._syncLayout();
    if (restoreFocus) this._applyFocus();
    this._prefetchMedia(ctx);
  }

  /** Nur Pfad und Spalten neu, Detail und Player bleiben stehen. */
  _renderNav() {
    const ctx = this._ctx();
    this.pathEl.innerHTML = renderPath(ctx);
    this._renderColumns(ctx);
  }

  /* ---- Auswahl ---- */

  _setSel(sel) {
    this.sel = sel;
    this._syncUrl();
  }

  _syncUrl() {
    syncViewUrl(this);
  }

  /** Showcase → Ordner, die Auswahl springt auf die Datei ("Im Ordner öffnen", nur Team). */
  _openInFolder(sel) {
    this.sel = validateSelection(sel, this.tree);
    setView(this, 'ordner');
  }

  _select(next, { focus = null, autoItem = false } = {}) {
    let target = validateSelection(next, this.tree);
    // Nur beim Öffnen eines Ordners, nicht beim Zurückgehen aus der Datei.
    if (autoItem) target = withAutoItem(target, this.tree);
    if (selectionEquals(target, this.sel)) {
      this.focusPending = focus;
      this._applyFocus();
      return;
    }
    let differing = SELECTION_KEYS.findIndex(key => (target[key] || null) !== (this.sel[key] || null));
    if (differing < 0) differing = 0;
    // Sprung auf eine andere Kooperation (z. B. aus dem Detail): ihre Gruppe öffnet sich
    const andereKoop = !!target.kooperationId && target.kooperationId !== this.sel.kooperationId;
    if (andereKoop) revealKoop(this, target.kooperationId);
    if ((target.kooperationId || null) !== (this.sel.kooperationId || null)) rohZuruecksetzen(this);
    this.focusPending = focus;
    this._setSel(target);
    this._render({ fromDepth: differing + 1, detailAnimate: true });
    if (andereKoop) scrollSelectedKoop(this);
  }

  _applyFocus() {
    const f = this.focusPending;
    this.focusPending = null;
    if (!f) return;
    let el = null;
    if (f.id) el = this.colsEl.querySelector(`.vb-col[data-depth="${f.depth}"] .vb-row[data-id="${cssEscape(String(f.id))}"]`);
    else el = this.colsEl.querySelector(`.vb-col[data-depth="${f.depth}"] .vb-row:not(.vb-row--upload)`);
    el?.focus({ preventScroll: true });
  }
}

installLayout(VideoBrowser.prototype);
installDetailRender(VideoBrowser.prototype);

/* ------------------------------------------------------------------ */
/* Anbindung an die Produktions-Detailseite                            */
/* ------------------------------------------------------------------ */

export async function mountVideoBrowserPane(detail, pane, isCurrent = () => true) {
  unmountVideoBrowser(detail);
  const browser = new VideoBrowser(detail, pane);
  detail._videoBrowser = browser;
  try {
    await browser.mount();
  } catch (error) {
    browser._setLinienWidth(null);
    browser.destroy();
    if (detail._videoBrowser === browser) detail._videoBrowser = null;
    throw error;
  }
  if (!isCurrent() || !pane.isConnected) {
    browser.destroy();
    if (detail._videoBrowser === browser) detail._videoBrowser = null;
  }
}

export function unmountVideoBrowser(detail) {
  detail._videoBrowser?.destroy();
  detail._videoBrowser = null;
}

export { VideoBrowser };
