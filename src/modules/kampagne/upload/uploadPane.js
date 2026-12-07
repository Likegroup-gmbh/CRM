// uploadPane.js
// Gemeinsames Verhalten der Tabs im Upload-Drawer (Mixin über installUploadPane(proto)):
// Gerüst, Rendern, Klicks per data-aktion, Drag & Drop auf den ganzen Tab, Dateiauswahl,
// Warteschlange (Entfernen, Codec-Prüfung, abgelehnte Dateien) und Footer.
//
// Der Tab-Handler liefert: tab, prefix, inputId, accept, _queue, _inhaltHtml(), _footerZustand(),
// _dateienAufnehmen(files, ziel), _hochladen(); optional _aktion(name, el), _wechsel(detail),
// _ersetzenMitDatei(ziel, file), _posterQuellen().
// Selects sind Standard-Selects (TableSelect). Ihr Feld beginnt mit dem prefix des Tabs, `_wechsel`
// bekommt das Detail von `table-select-change` ({ field, itemId, value, element }).

import { icon } from '../../../core/icons/IconSystem.js';
import { escapeHtml as esc } from '../../../core/format.js';
import { videoCodecErkennen } from '../../../core/media/videoCodec.js';
import { ansichtFuer } from './uploadAnsicht.js';
import { paneHtml, footerSetzen, meldungHtml } from './uploadBausteine.js';
import { anzahl, dauerText, groesseText, metaText } from './uploadFormat.js';
import { jobAktion } from './uploadFortschritt.js';
import { vorschauFreigeben } from './uploadVorschau.js';

let laufendeId = 0;
export const neueEintragId = () => `q${++laufendeId}`;

/** Darf ein Eintrag hochgeladen werden? HEVC erst nach "Trotzdem hochladen". */
export const istBereit = (q) => q.codec !== 'hevc' || q.trotzdem;

export function installUploadPane(proto) {
  Object.defineProperty(proto, 'ansicht', {
    get() { return ansichtFuer(this.tab); },
    configurable: true,
  });

  /** Beim Schließen: nicht mehr auf Wahlen der Standard-Selects hören (Listener am document). */
  proto.selectAbmelden = function () {
    this._selectAbbruch?.abort();
    this._selectAbbruch = null;
  };

  proto._paneInit = function () {
    this.selectAbmelden();
    this._umgeschaltet = new Set();
    this._meldungen = [];
    this._eigeneJobs = new Set();
    this._seit = 0;
    this._waehlZiel = null;
  };

  proto.renderTab = function (activeTab) {
    return paneHtml({ tab: this.tab, prefix: this.prefix, aktiv: activeTab === this.tab, inputId: this.inputId, accept: this.accept });
  };

  proto._pane = function () { return document.getElementById(`upload-tab-${this.tab}`); };

  proto._rendern = function () {
    const body = this._pane()?.querySelector('[data-pane-body]');
    if (!body) return;
    const scroll = body.scrollTop;
    body.innerHTML = this._inhaltHtml();
    body.scrollTop = scroll;
    this._footerAktualisieren();
    if (this._posterQuellen) this._posterSpeicher?.fuellen(body, this._posterQuellen());
    this.drawer._tabsAktualisieren?.();
  };

  proto._footerAktualisieren = function () {
    footerSetzen(this._pane(), this._footerZustand());
  };

  /** Footer aus Warteschlange, laufenden Jobs, frisch hochgeladenen Dateien und einem Hinweis (z. B. "als Finale übernommen"). */
  proto._footerStandard = function ({ aktiv = false, frisch = 0, hinweis = '', sperre = '', wort = ['Datei', 'Dateien'] } = {}) {
    const bereit = this._queue.filter(istBereit);
    const warn = this._queue.length - bereit.length;
    if (bereit.length) {
      const summe = bereit.reduce((s, q) => s + (q.file?.size || 0), 0);
      return {
        status: metaText(`${anzahl(bereit.length, `neue ${wort[0]}`, `neue ${wort[1]}`)}`, groesseText(summe), warn ? `${warn} mit Hinweis` : '', sperre),
        primaer: { label: `${anzahl(bereit.length, wort[0], wort[1])} hochladen`, aktion: 'hochladen', disabled: !!sperre },
        abbrechen: true,
      };
    }
    if (warn) return { status: `${anzahl(warn, wort[0], wort[1])} mit Hinweis`, primaer: { label: 'Hochladen', aktion: 'hochladen', disabled: true }, abbrechen: true };
    if (aktiv) return { status: 'Uploads laufen im Hintergrund weiter', primaer: { label: 'Schließen', aktion: 'schliessen' }, abbrechen: false };
    if (hinweis) return { status: hinweis, primaer: { label: 'Fertig', aktion: 'schliessen' }, abbrechen: false };
    if (frisch) return { status: `${anzahl(frisch, wort[0], wort[1])} hochgeladen`, primaer: { label: 'Fertig', aktion: 'schliessen' }, abbrechen: false };
    return { status: `Noch keine ${wort[1]} gewählt`, primaer: { label: 'Hochladen', aktion: 'hochladen', disabled: true }, abbrechen: true };
  };

  proto._istFrisch = function (asset) {
    return !!this._seit && !!asset?.created_at && new Date(asset.created_at).getTime() >= this._seit - 2000;
  };

  proto._gruppeOffen = function (key, standard) {
    return this._umgeschaltet.has(key) ? !standard : standard;
  };

  proto._ansichtGeaendert = function () {
    this._umgeschaltet.clear();
    this._rendern();
  };

  // ─── Warteschlange ─────────────────────────────────────────

  proto._abgelehnt = function (file, text) {
    this._meldungen.push({ ton: 'fehler', titel: file.name, text });
  };

  proto._codecPruefen = function (q) {
    q.codec = 'pruefe';
    videoCodecErkennen(q.file).then((codec) => {
      q.codec = codec || 'unbekannt';
      if (!q.entfernt) this._rendern();
    });
  };

  proto._entfernen = function (idx) {
    const [q] = this._queue.splice(idx, 1);
    if (q) vorschauFreigeben(q);
    this._rendern();
  };

  proto._queueLeeren = function () {
    this._queue.forEach(vorschauFreigeben);
    this._queue = [];
  };

  /** Abgelehnte Dateien und HEVC-Hinweise, oben in der Zielgruppe. */
  proto._meldungenHtml = function () {
    const fehler = this._meldungen.map((m, i) => meldungHtml({
      ...m, schliessen: { aktion: 'meldung-weg', attrs: ` data-idx="${i}"` },
    }));
    const hevc = this._queue.map((q, i) => (istBereit(q) ? '' : meldungHtml({
      ton: 'warnung',
      titel: q.file.name,
      text: 'H.265 (HEVC) erkannt: Windows-Kunden sehen nur ein Standbild mit Ton. Bitte als MP4 mit H.264 neu exportieren.',
      knoepfe: [
        { aktion: 'codec-ok', label: 'Trotzdem hochladen', attrs: ` data-idx="${i}"`, primaer: true },
        { aktion: 'entfernen', label: 'Entfernen', attrs: ` data-idx="${i}"` },
      ],
    })));
    const html = [...fehler, ...hevc].join('');
    return html ? `<div class="ud-meldungen">${html}</div>` : '';
  };

  /** Eintrag einer gewählten Datei; HEVC-Dateien ohne Freigabe zeigt _meldungenHtml. */
  proto._neuEintrag = function (q, idx, { chips = [], typIcon = 'film', removeKlasse = '' } = {}) {
    let codec = '';
    if (q.codec === 'pruefe') codec = 'Codec wird geprüft …';
    else if (q.codec === 'h264') codec = `H.264 ${icon('check', { size: 12, className: 'ud-ok' })}`;
    else if (q.codec === 'hevc') codec = '<span class="ud-warn-text">H.265</span>';
    const meta = [esc(groesseText(q.file.size)), codec].filter(Boolean).join(' · ');
    return {
      art: 'neu',
      key: `neu:${q.id}`,
      name: q.file.name,
      metaHtml: meta,
      poster: q.poster || null,
      typIcon,
      dauer: dauerText(q.dauer),
      format: q.isFinal ? q.variantName : null,
      tags: [{ text: 'Neu', ton: 'info' }],
      chips,
      aktionen: [{ aktion: 'entfernen', icon: 'x-mark', titel: 'Entfernen', klasse: removeKlasse, attrs: ` data-idx="${idx}"` }],
    };
  };

  // ─── Events ────────────────────────────────────────────────

  proto._waehlen = function (ziel = null) {
    this._waehlZiel = ziel;
    document.getElementById(this.inputId)?.click();
  };

  proto._gruppeUmschalten = function (key) {
    if (this._umgeschaltet.has(key)) this._umgeschaltet.delete(key);
    else this._umgeschaltet.add(key);
    this._rendern();
  };

  proto._klick = function (el) {
    const name = el.dataset.aktion;
    const idx = Number(el.dataset.idx);
    if (name === 'waehlen') return this._waehlen();
    if (name === 'gruppe') return this._gruppeUmschalten(el.dataset.gruppe);
    if (name === 'abbrechen' || name === 'schliessen') return this.drawer.close();
    if (name === 'hochladen') return this._hochladen();
    if (name === 'entfernen') return this._entfernen(idx);
    if (name === 'codec-ok') {
      if (this._queue[idx]) this._queue[idx].trotzdem = true;
      return this._rendern();
    }
    if (name === 'meldung-weg') {
      this._meldungen.splice(idx, 1);
      return this._rendern();
    }
    if (jobAktion(name, el.dataset.job, this._eigeneJobs)) return this._rendern();
    return this._aktion?.(name, el);
  };

  proto._bindPane = function () {
    const pane = this._pane();
    if (!pane) return;

    pane.addEventListener('click', (e) => {
      const el = e.target.closest('[data-aktion]');
      if (el && pane.contains(el) && !el.disabled) this._klick(el);
    });
    pane.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.ud-drop')) {
        e.preventDefault();
        this._waehlen();
      }
    });
    // Das Menü eines Selects hängt als Portal am body, die Wahl kommt deshalb am document an.
    // Zugeordnet wird über das Feld, nicht über den DOM: ein Neu-Rendern während das Menü offen ist
    // löst den Auslöser aus dem Baum, die Wahl soll trotzdem ankommen.
    this.selectAbmelden();
    this._selectAbbruch = new AbortController();
    document.addEventListener('table-select-change', (e) => {
      const detail = e.detail;
      if (detail?.field?.startsWith(`${this.prefix}-`) && this._pane()) this._wechsel?.(detail);
    }, { signal: this._selectAbbruch.signal });

    pane.addEventListener('change', (e) => {
      if (e.target.id !== this.inputId) return;
      const files = Array.from(e.target.files || []);
      const ziel = this._waehlZiel;
      this._waehlZiel = null;
      e.target.value = '';
      if (!files.length) return;
      if (ziel?.ersetzen) this._ersetzenMitDatei?.(ziel, files[0]);
      else this._dateienAufnehmen(files, ziel);
    });

    // Ganzer Tab als Ablage: Zähler gegen dragleave beim Überfahren von Kindelementen
    let tiefe = 0;
    const mitDateien = e => Array.from(e.dataTransfer?.types || []).includes('Files');
    pane.addEventListener('dragenter', (e) => {
      if (!mitDateien(e)) return;
      e.preventDefault();
      tiefe += 1;
      pane.classList.add('is-ziehen');
    });
    pane.addEventListener('dragover', (e) => { if (mitDateien(e)) e.preventDefault(); });
    pane.addEventListener('dragleave', () => {
      tiefe = Math.max(0, tiefe - 1);
      if (!tiefe) pane.classList.remove('is-ziehen');
    });
    pane.addEventListener('drop', (e) => {
      e.preventDefault();
      tiefe = 0;
      pane.classList.remove('is-ziehen');
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) this._dateienAufnehmen(files, null);
    });
  };
}
