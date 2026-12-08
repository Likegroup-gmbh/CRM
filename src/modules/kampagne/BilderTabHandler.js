// BilderTabHandler.js
// Stills-Tab im Upload-Drawer: Bilder je Feedbackschleife oder als Finale hochladen (direkt,
// nicht im Hintergrund), vorhandene löschen oder einem anderen Video zuordnen.
// Gerüst und Events: upload/uploadPane.js, Inhalt: bilderTabRender.js.

import { IMAGE_EXTENSIONS, IMAGE_MIME_PREFIX, MAX_IMAGE_SIZE } from '../../core/VideoUploadUtils.js';
import { STILL_FINAL_VARIANT } from '../../core/stills/stillAssets.js';
import { installUploadPane, neueEintragId } from './upload/uploadPane.js';
import { createLokaleVorschau, createPosterSpeicher } from './upload/uploadVorschau.js';
import { groesseText } from './upload/uploadFormat.js';
import { bilderTabInhaltHtml } from './bilderTabRender.js';
import { handleBilderUpload } from './bilderTabUpload.js';
import { assignImageToVideo, deleteExistingImage, getKoopVideos, loadExistingImages } from './bilderTabExisting.js';
import { FINAL_FELD, finalLoesen, finalSetzen, istSpiegel } from './bilderTabFinal.js';

export class BilderTabHandler {
  constructor(drawer) {
    this.drawer = drawer;
    this.tab = 'bilder';
    this.prefix = 'bilder';
    this.inputId = 'bilder-upload-file-input';
    this.accept = 'image/*,.jpg,.jpeg,.png,.webp,.heic,.heif';
    this._queue = [];
    this._existingImages = [];
    this._existingVersions = [];
    this._isUploadingImages = false;
    this._initialized = false;
    this._zielRunde = null;
    this._fortschritt = '';
    this._finalHinweis = '';
    this._posterSpeicher = createPosterSpeicher();
    this._vorschau = createLokaleVorschau(() => this._rendern());
    this._paneInit();
  }

  get isUploading() { return this._isUploadingImages; }

  /** Stills dieses Videos (Zähler im Tab); Verweise der Finalen Version (Als final) sind keine eigenen Dateien. */
  get anzahl() {
    return this._existingImages.filter(i => i.video_id && i.video_id === this.drawer.videoId && !istSpiegel(i)).length;
  }

  async ensureInitialized() {
    if (this._initialized) return;
    await this._loadExistingImages();
  }

  reset() {
    this._queueLeeren();
    this._existingImages = [];
    this._existingVersions = [];
    this._isUploadingImages = false;
    this._initialized = false;
    this._zielRunde = null;
    this._finalHinweis = '';
    this._paneInit();
  }

  abmelden() {}

  _loadExistingImages() {
    return loadExistingImages(this);
  }

  _koopVideos() {
    return getKoopVideos(this);
  }

  _ziel() {
    if (this._zielRunde) return this._zielRunde;
    return this._existingVersions.length ? Math.max(...this._existingVersions) : 1;
  }

  _neuerEintrag(file, ziel) {
    const q = { id: neueEintragId(), file, variantName: '', versionNumber: this._ziel() };
    if (this.drawer.preselectFinal || ziel?.isFinal) Object.assign(q, { variantName: STILL_FINAL_VARIANT, versionNumber: 1, isFinal: true });
    return q;
  }

  _dateienAufnehmen(files, ziel = null) {
    if (this._isUploadingImages) return;
    for (const file of files) {
      if (file.size > MAX_IMAGE_SIZE) {
        this._abgelehnt(file, `Zu groß (${groesseText(file.size)}, max. 50 MB).`);
        continue;
      }
      if (!file.type?.startsWith(IMAGE_MIME_PREFIX) && !IMAGE_EXTENSIONS.test(file.name)) {
        this._abgelehnt(file, 'Kein unterstütztes Bildformat.');
        continue;
      }
      if (this._queue.some(q => q.file?.name === file.name && q.file?.size === file.size)) continue;
      const q = this._neuerEintrag(file, ziel);
      this._vorschau.bild(q);
      this._queue.push(q);
    }
    this._rendern();
  }

  _inhaltHtml() {
    return bilderTabInhaltHtml(this);
  }

  _footerZustand() {
    if (this._isUploadingImages) {
      return { status: this._fortschritt, primaer: { label: 'Wird hochgeladen …', aktion: 'hochladen', disabled: true }, abbrechen: false };
    }
    return this._footerStandard({
      frisch: this._existingImages.filter(i => !istSpiegel(i) && this._istFrisch(i)).length,
      hinweis: this._finalHinweis,
      wort: ['Bild', 'Bilder'],
    });
  }

  _posterQuellen() {
    return new Map(this._existingImages.map(i => [`still:${i.id}`, { typ: 'still', asset: i }]));
  }

  // ─── Events ────────────────────────────────────────────────

  bindEvents() {
    this._bindPane();
    this._rendern();
  }

  _aktion(name, el) {
    if (this._isUploadingImages) return;
    const max = this._existingVersions.length ? Math.max(...this._existingVersions) : 0;
    if (name === 'loeschen') deleteExistingImage(this, el.dataset.id);
    else if (name === 'finale-waehlen') this._waehlen({ isFinal: true });
    else if (name === 'final-loesen') finalLoesen(this, el.dataset.id);
    else if (name === 'runde-starten') this._rundeSetzen(max + 1);
    else if (name === 'runde-zurueck') this._rundeSetzen(max || 1);
  }

  _rundeSetzen(runde) {
    const alt = this._ziel();
    this._zielRunde = runde;
    this._queue.forEach((q) => { if (!q.isFinal && q.versionNumber === alt) q.versionNumber = runde; });
    this._rendern();
  }

  _wechsel({ field, itemId, value }) {
    if (field === FINAL_FELD) {
      finalSetzen(this, itemId);
      return;
    }
    if (field === 'bilder-video-select') {
      assignImageToVideo(this, itemId, value || null);
      return;
    }
    if (field !== 'bilder-version-select') return;
    const q = this._queue[Number(itemId)];
    if (!q) return;
    if (value === 'final') Object.assign(q, { isFinal: true, versionNumber: 1, variantName: STILL_FINAL_VARIANT });
    else Object.assign(q, { isFinal: false, versionNumber: parseInt(value, 10) || 1, variantName: '' });
    this._rendern();
  }

  _hochladen() {
    this._finalHinweis = '';
    return handleBilderUpload(this);
  }

  showError(text) {
    this._meldungen.push({ ton: 'fehler', titel: 'Fehler', text });
    this._rendern();
  }
}

installUploadPane(BilderTabHandler.prototype);
