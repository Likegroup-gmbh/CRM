// StorysTabHandler.js
// Storys-Tab im Upload-Drawer: Story-Videos auswählen, Story und Feedbackschleife je Datei
// wählen, im Hintergrund nach SharePoint hochladen. Gerüst und Events: upload/uploadPane.js,
// Inhalt: storysTabRender.js, Warteschlange: storysTabQueue.js, Slots: storysTabSlots.js.

import { backgroundUploadService, UPLOAD_EVENTS } from '../../core/BackgroundUploadService.js';
import { installUploadPane, istBereit } from './upload/uploadPane.js';
import { createLokaleVorschau, createPosterSpeicher, vorschauFreigeben } from './upload/uploadVorschau.js';
import { fortschrittAbonnieren, fortschrittPatchen, hatAktiveJobs } from './upload/uploadFortschritt.js';
import { naechstesFormat } from './upload/uploadFormat.js';
import { STORY_KINDS, storysTabInhaltHtml } from './storysTabRender.js';
import { NEUE_STORY, chipAenderung, dateienAufnehmen } from './storysTabQueue.js';
import { FINAL_FELD, finalLoesen, finalSetzen, istSpiegel } from './storysTabFinal.js';
import { installStorysTabSlots } from './storysTabSlots.js';

export class StorysTabHandler {
  constructor(drawer) {
    this.drawer = drawer;
    this.tab = 'storys';
    this.prefix = 'storys';
    this.inputId = 'storys-upload-file-input';
    this.accept = 'video/*,.mp4,.mov,.avi,.mkv,.webm';
    this._queue = [];
    this._storySlots = [];
    this._initialized = false;
    this._zielRunde = null;
    this._finalHinweis = '';
    this._posterSpeicher = createPosterSpeicher();
    this._vorschau = createLokaleVorschau(q => this._vorschauFertig(q));
    this._paneInit();
    this._onStorysDoneBound = (e) => this._onStorysDoneEvent(e);
  }

  get isUploading() { return false; }

  get anzahl() { return this._storySlots.length; }

  async ensureInitialized() {
    if (this._initialized) return;
    await this._loadExistingStorys();
  }

  reset() {
    this._queueLeeren();
    this._storySlots = [];
    this._initialized = false;
    this._zielRunde = null;
    this._finalHinweis = '';
    this._paneInit();
    this.abmelden();
    window.removeEventListener(UPLOAD_EVENTS.STORYS_DONE, this._onStorysDoneBound);
  }

  abmelden() {
    this._abo?.();
    this._abo = null;
  }

  _maxRunde() {
    return Math.max(0, ...this._storySlots.flatMap(s => s.existingVersions || []));
  }

  _ziel() {
    return this._zielRunde || this._maxRunde() || 1;
  }

  _dateienAufnehmen(files, ziel) {
    dateienAufnehmen(this, files, ziel);
  }

  _vorschauFertig(q) {
    if (q.isFinal && !q.formatManuell) q.variantName = naechstesFormat(q.breite, q.hoehe) || q.variantName;
    this._rendern();
  }

  _inhaltHtml() {
    return storysTabInhaltHtml(this);
  }

  _footerZustand() {
    const aktiv = hatAktiveJobs(this.drawer.videoId, STORY_KINDS);
    // Neue Storys bekommen ihre Nummer beim Start des Jobs: ein zweiter Job darf erst danach laufen
    return this._footerStandard({
      aktiv,
      sperre: aktiv ? 'startet nach dem laufenden Upload' : '',
      frisch: this._storySlots.flatMap(s => s.assets).filter(a => !istSpiegel(a) && this._istFrisch(a)).length,
      hinweis: this._finalHinweis,
    });
  }

  _posterQuellen() {
    return new Map(this._storySlots.flatMap(s => s.assets).map(a => [`story:${a.id}`, { typ: 'story', asset: a }]));
  }

  // ─── Events ────────────────────────────────────────────────

  bindEvents() {
    this._bindPane();
    this.abmelden();
    this._abo = fortschrittAbonnieren({
      videoId: this.drawer.videoId,
      kinds: STORY_KINDS,
      onStruktur: () => this._rendern(),
      onFortschritt: (item) => { if (!fortschrittPatchen(this._pane(), item)) this._rendern(); },
    });
    if (hatAktiveJobs(this.drawer.videoId, STORY_KINDS)) this._listenForStorysDone();
    this._rendern();
  }

  _aktion(name, el) {
    const max = this._maxRunde();
    if (name === 'loeschen') this._deleteAsset(el.dataset.id);
    else if (name === 'slot-loeschen') this._deleteSlot(el.dataset.slot);
    else if (name === 'finale-waehlen') this._waehlen({ isFinal: true, slotId: el.dataset.slot });
    else if (name === 'final-loesen') finalLoesen(this, el.dataset.id);
    else if (name === 'runde-starten') this._rundeSetzen(max + 1);
    else if (name === 'runde-zurueck') this._rundeSetzen(max || 1);
  }

  _rundeSetzen(runde) {
    const alt = this._ziel();
    this._zielRunde = runde;
    this._queue.forEach((q) => {
      if (!q.isFinal && q.slotId !== NEUE_STORY && q.versionNumber === alt) q.versionNumber = runde;
    });
    this._rendern();
  }

  _wechsel(detail) {
    if (detail.field === FINAL_FELD) finalSetzen(this, detail.itemId, detail.value);
    else chipAenderung(this, detail);
  }

  // ─── Upload ────────────────────────────────────────────────

  _listenForStorysDone() {
    window.removeEventListener(UPLOAD_EVENTS.STORYS_DONE, this._onStorysDoneBound);
    window.addEventListener(UPLOAD_EVENTS.STORYS_DONE, this._onStorysDoneBound);
  }

  _hochladen() {
    const bereit = this._queue.filter(istBereit);
    if (!bereit.length || hatAktiveJobs(this.drawer.videoId, STORY_KINDS)) return null;

    this._listenForStorysDone();
    const jobId = backgroundUploadService.enqueueStorysJob({
      videoId: this.drawer.videoId,
      metadaten: this.drawer.metadaten,
      queue: bereit.map(q => ({
        file: q.file,
        slotId: q.slotId,
        versionNumber: q.versionNumber,
        variantName: q.isFinal ? q.variantName : '',
        isFinal: !!q.isFinal,
      })),
      storySlots: this._storySlots,
    });
    this._eigeneJobs.add(jobId);
    this._seit ||= Date.now();
    this._finalHinweis = '';
    bereit.forEach(vorschauFreigeben);
    this._queue = this._queue.filter(q => !istBereit(q));
    this._rendern();
    return jobId;
  }

  _onStorysDoneEvent(e) {
    const { videoId } = e.detail || {};
    if (videoId !== this.drawer.videoId) return;
    if (this._pane()) this._loadExistingStorys();
    if (typeof this.drawer.onStorysSuccess === 'function') {
      this.drawer.onStorysSuccess(e.detail?.result?.storysFolderUrl || null);
    }
  }

  showError(text) {
    this._meldungen.push({ ton: 'fehler', titel: 'Fehler', text });
    this._rendern();
  }
}

installUploadPane(StorysTabHandler.prototype);
installStorysTabSlots(StorysTabHandler.prototype);
