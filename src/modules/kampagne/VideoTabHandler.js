// VideoTabHandler.js
// Video-Tab im Upload-Drawer: Videos je Feedbackschleife bzw. als Finale Version (je Format)
// im Hintergrund hochladen, vorhandene ersetzen oder löschen. Gerüst und Events: upload/uploadPane.js,
// Inhalt: videoTabRender.js, Warteschlange: videoTabQueue.js, Bestand: videoTabExisting.js.

import { backgroundUploadService, UPLOAD_EVENTS } from '../../core/BackgroundUploadService.js';
import { installUploadPane, istBereit } from './upload/uploadPane.js';
import { createLokaleVorschau, createPosterSpeicher, vorschauFreigeben } from './upload/uploadVorschau.js';
import { fortschrittAbonnieren, fortschrittPatchen, hatAktiveJobs } from './upload/uploadFortschritt.js';
import { naechstesFormat } from './upload/uploadFormat.js';
import { VIDEO_KINDS, videoTabInhaltHtml } from './videoTabRender.js';
import { chipAenderung, dateienAufnehmen, rundeSetzen } from './videoTabQueue.js';
import { deleteExistingAsset, loadExistingVideoAssets, replaceMitDatei } from './videoTabExisting.js';
import { FINAL_FELD, finalLoesen, finalSetzen, istSpiegel } from './videoTabFinal.js';

export class VideoTabHandler {
  constructor(drawer) {
    this.drawer = drawer;
    this.tab = 'video';
    this.prefix = 'video';
    this.inputId = 'video-upload-file-input';
    this.accept = 'video/*,.mp4,.mov,.avi,.mkv,.webm';
    this._queue = [];
    this._existingVersions = [];
    this._existingAssets = [];
    this._geladen = false;
    this._zielRunde = null;
    this._finalHinweis = '';
    this._posterSpeicher = createPosterSpeicher();
    this._vorschau = createLokaleVorschau(q => this._vorschauFertig(q));
    this._paneInit();
    this._onVideoDoneBound = (e) => this._onVideoDoneEvent(e);
  }

  // Video-Uploads laufen im Hintergrund und blockieren das Schließen nicht
  get isUploading() { return false; }

  // Verweise der Finalen Version (Als final) sind keine eigenen Dateien
  get anzahl() { return this._existingAssets.filter(a => !istSpiegel(a)).length; }

  reset() {
    this._queueLeeren();
    this._existingAssets = [];
    this._existingVersions = [];
    this._geladen = false;
    this._zielRunde = null;
    this._finalHinweis = '';
    this._paneInit();
    this.abmelden();
    window.removeEventListener(UPLOAD_EVENTS.VIDEO_DONE, this._onVideoDoneBound);
  }

  /** Beim Schließen: Fortschritt nicht mehr verfolgen (VIDEO_DONE bleibt, siehe VideoUploadDrawer.destroy). */
  abmelden() {
    this._abo?.();
    this._abo = null;
  }

  laden() {
    return loadExistingVideoAssets(this);
  }

  /** Feedbackschleife, in die neue Dateien standardmäßig gehen. */
  _ziel() {
    if (this._zielRunde) return this._zielRunde;
    return this._existingVersions.length ? Math.max(...this._existingVersions) : 1;
  }

  _addFiles(files) {
    dateienAufnehmen(this, files);
  }

  _dateienAufnehmen(files, ziel) {
    dateienAufnehmen(this, files, ziel);
  }

  _vorschauFertig(q) {
    if (q.isFinal && !q.formatManuell) q.variantName = naechstesFormat(q.breite, q.hoehe) || q.variantName;
    this._rendern();
  }

  _inhaltHtml() {
    return videoTabInhaltHtml(this);
  }

  _footerZustand() {
    return this._footerStandard({
      aktiv: hatAktiveJobs(this.drawer.videoId, VIDEO_KINDS),
      frisch: this._existingAssets.filter(a => !istSpiegel(a) && this._istFrisch(a)).length,
      hinweis: this._finalHinweis,
    });
  }

  _posterQuellen() {
    return new Map(this._existingAssets.map(a => [`video:${a.id}`, { typ: 'video', asset: a }]));
  }

  // ─── Events ────────────────────────────────────────────────

  bindEvents() {
    this._bindPane();
    this.abmelden();
    this._abo = fortschrittAbonnieren({
      videoId: this.drawer.videoId,
      kinds: VIDEO_KINDS,
      onStruktur: () => this._rendern(),
      onFortschritt: (item) => { if (!fortschrittPatchen(this._pane(), item)) this._rendern(); },
    });
    if (hatAktiveJobs(this.drawer.videoId, VIDEO_KINDS)) this._listenForVideoDone();
    this._rendern();
  }

  _aktion(name, el) {
    const max = this._existingVersions.length ? Math.max(...this._existingVersions) : 0;
    if (name === 'loeschen') {
      const asset = this._existingAssets.find(a => a.id === el.dataset.id);
      if (asset) deleteExistingAsset(this, asset);
    } else if (name === 'ersetzen') {
      this._waehlen({ ersetzen: el.dataset.id, versionNumber: parseInt(el.dataset.version, 10) || 1, variantName: el.dataset.variant || '' });
    } else if (name === 'finale-waehlen') {
      this._waehlen({ isFinal: true, variantName: el.dataset.variante });
    } else if (name === 'final-loesen') {
      finalLoesen(this, el.dataset.id);
    } else if (name === 'runde-starten') {
      rundeSetzen(this, max + 1);
    } else if (name === 'runde-zurueck') {
      rundeSetzen(this, max || 1);
    }
  }

  _wechsel(detail) {
    if (detail.field === FINAL_FELD) finalSetzen(this, detail.itemId, detail.value);
    else chipAenderung(this, detail);
  }

  _ersetzenMitDatei(ziel, file) {
    replaceMitDatei(this, ziel, file);
  }

  // ─── Upload (Hintergrund) ──────────────────────────────────

  /** Abschluss-Event abonnieren (Refresh und Callbacks, auch wenn der Drawer zu ist). */
  _listenForVideoDone() {
    window.removeEventListener(UPLOAD_EVENTS.VIDEO_DONE, this._onVideoDoneBound);
    window.addEventListener(UPLOAD_EVENTS.VIDEO_DONE, this._onVideoDoneBound);
  }

  /** Bereite Dateien als ein Job; Dateien mit HEVC-Hinweis bleiben in der Warteschlange. */
  _hochladen() {
    const bereit = this._queue.filter(istBereit);
    if (!bereit.length) return null;

    this._listenForVideoDone();
    const jobId = backgroundUploadService.enqueueVideoJob({
      videoId: this.drawer.videoId,
      metadaten: this.drawer.metadaten,
      queue: bereit.map(q => ({
        file: q.file,
        variantName: q.isFinal ? q.variantName : '',
        versionNumber: q.isFinal ? 1 : q.versionNumber,
        isFinal: !!q.isFinal,
      })),
      videoName: this.drawer.metadaten?.videoName || null,
    });
    this._eigeneJobs.add(jobId);
    this._seit ||= Date.now();
    this._finalHinweis = '';
    bereit.forEach(vorschauFreigeben);
    this._queue = this._queue.filter(q => !istBereit(q));
    this._rendern();
    return jobId;
  }

  handleUpload() {
    return this._hochladen();
  }

  _onVideoDoneEvent(e) {
    const { videoId } = e.detail || {};
    if (videoId !== this.drawer.videoId) return;
    if (this._pane()) loadExistingVideoAssets(this);
    if (typeof this.drawer.onSuccess === 'function') {
      this.drawer.onSuccess(e.detail?.result?.linkContent || null, null,
        e.detail?.result?.videoName || null, e.detail?.result?.folderUrl || null);
    }
    if (e.detail?.result?.hasFinalUpload) {
      this.drawer.onFinaleChanged?.(videoId);
    }
  }

  showError(text) {
    this._meldungen.push({ ton: 'fehler', titel: 'Fehler', text });
    this._rendern();
  }
}

installUploadPane(VideoTabHandler.prototype);
