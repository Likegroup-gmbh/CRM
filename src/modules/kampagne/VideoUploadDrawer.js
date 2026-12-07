// VideoUploadDrawer.js
// Drawer "Datei hochladen" an einem Video: Tabs Video, Storys, Stills (bzw. eine eigene
// Upload-Spalte). Full-Bleed: Tab-Leiste, scrollender Inhalt je Tab, fester Footer.
// Tab-Leiste: upload/uploadDrawerTabs.js, Inhalt und Upload: die Tab-Handler.

import { VideoTabHandler } from './VideoTabHandler.js';
import { StorysTabHandler } from './StorysTabHandler.js';
import { BilderTabHandler } from './BilderTabHandler.js';
import { CustomUploadTabHandler } from './CustomUploadTabHandler.js';
import { UPLOAD_EVENTS } from '../../core/BackgroundUploadService.js';
import { DRAWER_EXIT_MS } from '../../core/animation/drawer.js';
import { escapeHtml as esc } from '../../core/format.js';
import { installUploadDrawerTabs } from './upload/uploadDrawerTabs.js';

export class VideoUploadDrawer {
  constructor() {
    this.drawerId = 'video-upload-drawer';
    this.videoId = null;
    this.kooperationId = null;
    this.metadaten = null;
    this.onSuccess = null;
    this.onBilderSuccess = null;
    this.onStorysSuccess = null;

    this._activeTab = 'video';

    this.videoTab = new VideoTabHandler(this);
    this.storysTab = new StorysTabHandler(this);
    this.bilderTab = new BilderTabHandler(this);
    this.customTab = new CustomUploadTabHandler(this);
    this.customMeta = null;
    this.onFinaleChanged = null;
  }

  /**
   * @param {string} videoId
   * @param {object} metadaten
   * @param {function} onSuccess
   * @param {function} [onBilderSuccess]
   * @param {function} [onStorysSuccess]
   */
  async open(videoId, metadaten, onSuccess, onBilderSuccess, onStorysSuccess, { initialTab = 'video', preselectFinal = false, ohneStorys = false, onBilderCleared, onStorysCleared, onBilderChanged, onFinaleChanged, onVideoAssetDeleted, customMeta } = {}) {
    this.videoId = videoId;
    // Content-Stück mit Format "Instagram Story": die Story ist die Fassung im Video-Ordner (ADR 0088)
    this.ohneStorys = !!ohneStorys;
    if (this.ohneStorys && initialTab === 'storys') initialTab = 'video';
    this.kooperationId = metadaten.kooperationId;
    this.metadaten = metadaten;
    this.onSuccess = onSuccess;
    this.onBilderSuccess = onBilderSuccess || null;
    this.onStorysSuccess = onStorysSuccess || null;
    this.onBilderCleared = onBilderCleared || null;
    this.onStorysCleared = onStorysCleared || null;
    this.onBilderChanged = onBilderChanged || null;
    this.onFinaleChanged = onFinaleChanged || null;
    // Gleicht Video und Tabellenzeile ab, nachdem eine Datei gelöscht wurde
    this.onVideoAssetDeleted = onVideoAssetDeleted || null;
    this.customMeta = customMeta || null;
    // Neue Dateien starten mit "Finale Version" vorausgewählt (Finale-Spalten-Button)
    this.preselectFinal = !!preselectFinal;

    this.videoTab.reset();
    this.storysTab.reset();
    this.bilderTab.reset();
    this.customTab.reset();

    this._activeTab = initialTab;

    this.createDrawer();
    this.renderForm();
    this.bindEvents();
    if (initialTab === 'custom') return;

    // Alle Tabs laden, damit die Zähler in der Tab-Leiste stimmen
    await Promise.all([
      this.videoTab.laden(),
      this.ohneStorys ? null : this.storysTab.ensureInitialized(),
      this.bilderTab.ensureInitialized(),
    ]);
  }

  // ─── Drawer Shell ──────────────────────────────────────────

  _untertitel() {
    const m = this.metadaten || {};
    if (this._activeTab === 'custom') return m.creatorName || '';
    return [m.creatorName, m.videoName || m.videoTitel].filter(Boolean).join(' · ');
  }

  createDrawer() {
    this.removeDrawer();

    const overlay = document.createElement('div');
    overlay.className = 'drawer-overlay';
    overlay.id = `${this.drawerId}-overlay`;

    const panel = document.createElement('div');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Datei hochladen');
    panel.className = 'drawer-panel drawer-panel--upload';
    panel.id = this.drawerId;

    const untertitel = this._untertitel();
    panel.innerHTML = `
      <div class="drawer-header ud-header">
        <div class="drawer-header-left ud-header__text">
          <span class="drawer-title">Datei hochladen</span>
          ${untertitel ? `<span class="ud-header__unter">${esc(untertitel)}</span>` : ''}
        </div>
        <div class="drawer-header-right">
          <button type="button" class="drawer-close-btn" aria-label="Schließen">&times;</button>
        </div>
      </div>
      <div class="drawer-body ud-body" id="${this.drawerId}-body"></div>`;

    document.body.appendChild(overlay);
    document.body.appendChild(panel);

    requestAnimationFrame(() => {
      panel.classList.add('show');
    });
  }

  renderForm() {
    const body = document.getElementById(`${this.drawerId}-body`);
    if (!body) return;

    if (this._activeTab === 'custom') {
      body.innerHTML = `
        ${this._tabsHtml()}
        <div class="ud-pane ud-pane--custom" data-pane="custom">
          <div class="ud-pane__body">${this.customTab.renderTab('custom')}</div>
        </div>`;
      return;
    }

    body.innerHTML = `
      ${this._tabsHtml()}
      ${this.videoTab.renderTab(this._activeTab)}
      ${this.ohneStorys ? '' : this.storysTab.renderTab(this._activeTab)}
      ${this.bilderTab.renderTab(this._activeTab)}`;
  }

  // ─── Event Binding ─────────────────────────────────────────

  bindEvents() {
    const panel = document.getElementById(this.drawerId);
    const overlay = document.getElementById(`${this.drawerId}-overlay`);
    if (!panel) return;

    overlay?.addEventListener('click', () => this.close());
    panel.querySelector('.drawer-close-btn')?.addEventListener('click', () => this.close());

    this._onKeyBound = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) this.close();
    };
    document.addEventListener('keydown', this._onKeyBound);

    if (this._activeTab === 'custom') {
      this.customTab.bindEvents(panel);
      return;
    }

    this._bindTabs(panel);
    this.videoTab.bindEvents();
    if (!this.ohneStorys) this.storysTab.bindEvents();
    this.bilderTab.bindEvents();

    this._onJobsChangedBound = () => this._tabsAktualisieren();
    window.addEventListener(UPLOAD_EVENTS.QUEUE_CHANGED, this._onJobsChangedBound);
  }

  _listenerAbmelden() {
    if (this._onJobsChangedBound) {
      window.removeEventListener(UPLOAD_EVENTS.QUEUE_CHANGED, this._onJobsChangedBound);
      this._onJobsChangedBound = null;
    }
    if (this._onKeyBound) {
      document.removeEventListener('keydown', this._onKeyBound);
      this._onKeyBound = null;
    }
    this._segmentAbmelden?.();
    this._segmentAbmelden = null;
    for (const tab of [this.videoTab, this.storysTab, this.bilderTab]) {
      tab.abmelden();
      tab.selectAbmelden();
    }
  }

  // ─── Shared State ──────────────────────────────────────────

  isAnyUploadActive() {
    // Nur Stills laden direkt hoch und blockieren das Schließen; Videos und Storys laufen im Hintergrund.
    return this.bilderTab.isUploading;
  }

  // ─── Close / Cleanup ──────────────────────────────────────

  close() {
    if (this.isAnyUploadActive()) return;

    document.getElementById(this.drawerId)?.classList.remove('show');
    this._listenerAbmelden();

    setTimeout(() => this.removeDrawer(), DRAWER_EXIT_MS);
  }

  removeDrawer() {
    document.getElementById(`${this.drawerId}-overlay`)?.remove();
    document.getElementById(this.drawerId)?.remove();
  }

  /**
   * Vollständiger Teardown beim Zerstören der Tabelle.
   * Entfernt die window-Listener der Tab-Handler (VIDEO_DONE/STORYS_DONE/
   * CUSTOM_DONE) und QUEUE_CHANGED, die sonst pro neu erzeugter Tabellen-
   * Instanz auf window hängen bleiben würden.
   *
   * Bewusst NICHT in close() aufgerufen: auf der Kampagne-Detailseite ist der
   * Tabellen-eigene Upload-Handler nicht registriert, daher ist der DONE-
   * Listener des Drawers die einzige UI-Aktualisierung nach einem Hintergrund-
   * Upload. Er darf erst entfernt werden, wenn die Tabelle selbst verschwindet.
   */
  destroy() {
    this.videoTab.reset();
    this.storysTab.reset();
    this.bilderTab.reset();
    this.customTab.reset();
    this._listenerAbmelden();
    this.removeDrawer();
  }
}

installUploadDrawerTabs(VideoUploadDrawer.prototype);
