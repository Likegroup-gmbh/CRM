// kampagneKalender.js
// Kalender der Kooperationsvideos (CONTEXT.md "Kalender (Videos-Tab)"), je Produktion eine Farbe. Steht als
// Sicht „Kalender“ auf der Kampagnenseite (kampagneSicht.js) und im Videos-Tab (videoBrowserKalender.js),
// dort mit Umfang (`scope`), der Suche des Tabs, eigener URL (`onState`) und eigenem Öffnen (`oeffne`).
// Das Team zieht Karten zwischen Tagen und zwischen Kalender und Liste „Ohne Posting-Datum“ und ändert
// damit das Posting-Datum. Kunden sehen nur. Ein Klick öffnet das Video im Videos-Tab seiner Produktion.
// „Produktionen“ blendet Produktionen aus und färbt sie um, die Farbe liegt an der Produktion
// (kampagneKalenderProduktionen.js). „PDF-Export“ druckt den sichtbaren Zeitraum als Kalender-PDF
// (kampagneKalenderPdf.js), beides für Team und Kunden.
// URL der Kampagnenseite: ?sicht=kalender&modus=woche&datum=2026-11-01&dichte=kompakt (Standardwerte fehlen).

import { CalendarGrid } from '../../core/components/CalendarGrid.js';
import { bindSegmentSwitches, syncSegmentThumbs } from '../../core/components/SegmentSwitch.js';
import { SearchInput } from '../../core/components/SearchInput.js';
import { formatDateLocal, isInPeriod, parseDateOnly } from '../../core/calendarDates.js';
import { getPoster } from '../../core/media/PosterCache.js';
import { mitPostingDatum, savePostingDatum } from '../video-browser/videoBrowserKalenderData.js';
import { bindKalenderListe } from '../video-browser/videoBrowserKalenderListe.js';
import { selectionToSearch } from '../video-browser/videoBrowserSelection.js';
import { ladeKampagnenKalender } from './kampagneKalenderDaten.js';
import { kalenderModell, sichtbar, zaehlerText } from './kampagneKalenderModell.js';
import { DICHTE_ATTR, DICHTEN, SUCHE_ID, kalenderPaneHtml, karteHtml, listeHtml } from './kampagneKalenderRender.js';
import { installKalenderPdf } from './kampagneKalenderPdf.js';
import { installKalenderPdfZeitraum } from './kampagneKalenderPdfZeitraum.js';
import { installKalenderProduktionen } from './kampagneKalenderProduktionen.js';
import { installKalenderWeitere } from './kampagneKalenderWeitere.js';

const KARTEN_JE_TAG = 2;
const URL_KEYS = ['modus', 'datum', 'dichte'];

export function kalenderAusUrl(search) {
  const p = new URLSearchParams(search || '');
  const datum = p.get('datum') || '';
  return {
    modus: p.get('modus') === 'woche' ? 'woche' : 'monat',
    datum: /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : null,
    dichte: DICHTEN.includes(p.get('dichte')) ? p.get('dichte') : 'karten'
  };
}

/** `state` null entfernt die Parameter (Sicht verlassen). */
export function kalenderInUrl(search, state) {
  const p = new URLSearchParams(search || '');
  URL_KEYS.forEach(k => p.delete(k));
  if (state) {
    if (state.modus === 'woche') p.set('modus', 'woche');
    if (state.datum) p.set('datum', state.datum);
    if (state.dichte !== 'karten') p.set('dichte', state.dichte);
  }
  const qs = p.toString();
  return qs ? `?${qs}` : '';
}

function ersetzeSuche(search) {
  if (!window.history?.replaceState) return;
  const { pathname, hash } = window.location;
  window.history.replaceState(window.history.state, '', `${pathname}${search}${hash}`);
}

const toast = (type, text) => window.toastSystem?.show?.(text, type);

class KampagneKalender {
  constructor(pane, { kampagneId, produktionen = null, team = false, suche = true, start = null, scope = null, rechtsEl = null, onState = null, oeffne = null }) {
    this.pane = pane;
    this.kampagneId = kampagneId;
    this.produktionen = produktionen;
    this.team = team;
    this.mitSuche = suche;
    this.scope = scope;
    this.rechtsEl = rechtsEl;
    this.onState = onState;
    this.oeffneExtern = oeffne;
    const url = start || kalenderAusUrl(window.location.search);
    this.dichte = url.dichte;
    this.modus = url.modus;
    this.datum = url.datum;
    this.suche = '';
    this.ausgeblendet = new Set();
    this.farben = {};
    this.rows = null;
    this.dateien = new Map();
    this.modell = { eintraege: [], produktionen: [] };
    this.sicht = { geplant: [], ohneDatum: [] };
    this.gen = 0;
    this.aktiv = false;
    this.destroyed = false;
    this.grid = null;
    this.weitere = null;
    this.cleanups = [];
    this.abort = new AbortController();
  }

  show() {
    this.aktiv = true;
    if (!this.grid) this._mount();
    this._render();
    this.grid.syncViewThumb();
    syncSegmentThumbs(this.pane, { attr: DICHTE_ATTR });
    this._syncUrl();
    void this.reload();
  }

  hide() {
    this.aktiv = false;
    this._schliessePopover();
    if (!this.onState) ersetzeSuche(kalenderInUrl(window.location.search, null));
  }

  /** Suche von außen (Videos-Tab: Feld in der Tab-Zeile). Ausgeblendet nur merken, show() rendert. */
  setSuche(query) {
    this.suche = query || '';
    if (this.aktiv) this._render();
  }

  /** Neu filtern, wenn sich `scope` geändert hat (Umfang im Videos-Tab). */
  aktualisiere() {
    this._neuesModell();
    this._render();
  }

  destroy() {
    this.destroyed = true;
    this.gen += 1;
    this._schliessePopover();
    this.abort.abort();
    this.cleanups.forEach(fn => fn());
    this.cleanups = [];
    this.grid?.destroy();
    this.grid = null;
  }

  /** Neu laden (Sicht geöffnet). Ältere Antworten und Antworten nach einem Verschieben verfallen. */
  async reload() {
    const gen = ++this.gen;
    let daten;
    try {
      daten = await ladeKampagnenKalender(this.kampagneId, { mitProduktionen: !this.produktionen });
    } catch (err) {
      if (this.destroyed || gen !== this.gen) return;
      console.error('Kampagne: Kalender konnte nicht geladen werden', err);
      toast('error', 'Kalender konnte nicht geladen werden.');
      daten = { rows: this.rows || [], dateien: this.dateien };
    }
    if (this.destroyed || gen !== this.gen) return;
    this.rows = daten.rows;
    this.dateien = daten.dateien;
    if (daten.produktionen) this.produktionen = daten.produktionen;
    this._neuesModell();
    if (this.aktiv) this._render();
  }

  _mount() {
    const { pane, abort } = this;
    pane.innerHTML = kalenderPaneHtml({ team: this.team, dichte: this.dichte, suche: this.mitSuche });
    if (this.mitSuche) SearchInput.bind(SUCHE_ID, (q) => this.setSuche(q), abort.signal);
    // Umfang steht vor dem PDF-Export: Aktion bleibt ganz rechts
    if (this.rechtsEl) {
      const rechts = pane.querySelector('[data-kk-rechts]');
      rechts.insertBefore(this.rechtsEl, rechts.querySelector('[data-kk-pdf]'));
    }
    this.cleanups.push(bindSegmentSwitches(pane.querySelector('.kk-leiste'), (_id, dichte) => {
      this.dichte = dichte;
      this.grid.opts.dayLimit = this._tagesLimit();
      this._syncUrl();
      this._render();
    }, { attr: DICHTE_ATTR }));
    this._bindeProduktionen();
    this._bindePdf();

    this.grid = new CalendarGrid(pane.querySelector('[data-kk-grid]'), {
      layout: 'band',
      view: this.modus === 'woche' ? 'week' : 'month',
      anchor: this.datum || new Date(),
      getEvents: () => this.sicht.geplant.map(e => ({
        id: e.id, date: e.postingDatum, title: e.creator, tooltip: e.titel || undefined, draggable: true, eintrag: e
      })),
      renderEvent: ev => karteHtml(ev.eintrag, this.dichte),
      dayLimit: this._tagesLimit(),
      onMove: this.team ? (id, iso) => this.verschiebe(id, iso) : undefined,
      onSelect: id => this.oeffne(id),
      onMore: more => this._zeigeWeitere(more),
      onStateChange: ({ view, anchor }) => this._onGridState(view, anchor)
    });

    const liste = pane.querySelector('[data-kk-liste]');
    if (liste) {
      bindKalenderListe(liste, { onDrop: id => this.verschiebe(id, null), cleanups: this.cleanups });
      liste.addEventListener('click', (e) => {
        if (e.target.closest('a[href]')) return;
        const card = e.target.closest('[data-vb-kal-card]');
        if (card) this.oeffne(card.dataset.vbKalCard);
      }, { signal: abort.signal });
    }
  }

  _tagesLimit() {
    return this.dichte === 'kompakt' ? null : KARTEN_JE_TAG;
  }

  _neuesModell() {
    this.modell = kalenderModell(this.rows || [], {
      produktionen: this.produktionen || [], dateien: this.dateien, scope: this.scope?.(), farben: this.farben
    });
  }

  _render() {
    if (!this.grid) return;
    this.sicht = sichtbar(this.modell, { suche: this.suche, ausgeblendet: this.ausgeblendet });
    this._schliesseWeitere();
    this.grid.render();
    this._renderProduktionenKnopf();
    this.pane.querySelector('[data-kk-zaehler]').textContent = this.rows ? zaehlerText(this.sicht) : '';
    const body = this.pane.querySelector('[data-kk-liste-body]');
    if (body) {
      this.pane.querySelector('[data-kk-liste-zahl]').textContent = String(this.sicht.ohneDatum.length);
      const alle = this.modell.eintraege.filter(e => !e.postingDatum).length;
      body.innerHTML = listeHtml({ geladen: this.rows !== null, alle, treffer: this.sicht.ohneDatum });
    }
    this.fuellePoster(this.pane);
  }

  /** Poster, die noch nicht im Speicher lagen, nachladen. PosterCache sammelt sie zu einem Call. */
  fuellePoster(root) {
    root.querySelectorAll('[data-kk-poster]').forEach((el) => {
      const e = this._eintrag(el.dataset.kkPoster);
      el.removeAttribute('data-kk-poster');
      if (!e?.datei) return;
      getPoster({ type: 'video', asset: e.datei }).then((url) => {
        if (!url || !el.isConnected) return;
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.src = url;
        el.replaceChildren(img);
      }, () => {});
    });
  }

  _eintrag(id) {
    return this.modell.eintraege.find(e => e.id === id) || null;
  }

  _schliessePopover() {
    this._schliesseWeitere();
    this._schliesseProduktionen();
    this._schliessePdf();
  }

  _onGridState(view, anchor) {
    const today = parseDateOnly(new Date());
    this.modus = view === 'week' ? 'woche' : 'monat';
    // Zeitraum mit heute: kein Datum in der URL, der Link zeigt dann immer den laufenden Zeitraum
    this.datum = isInPeriod(today, anchor, view) ? null : formatDateLocal(anchor);
    this._syncUrl();
  }

  _syncUrl() {
    if (!this.aktiv) return;
    const state = { modus: this.modus, datum: this.datum, dichte: this.dichte };
    if (this.onState) this.onState(state);
    else ersetzeSuche(kalenderInUrl(window.location.search, state));
  }

  oeffne(id) {
    const e = this._eintrag(id);
    if (e && this.oeffneExtern) {
      this.oeffneExtern(e);
      return;
    }
    if (!e?.produktion.id) return;
    const search = selectionToSearch('?tab=videos', { kooperationId: e.kooperationId, videoId: e.id });
    window.navigateTo(`/produktion/${e.produktion.id}${search}`);
  }

  /** Posting-Datum setzen (`iso`) oder entfernen (`null`), optimistisch mit Rücksprung bei Fehler. */
  async verschiebe(videoId, iso) {
    const row = (this.rows || []).find(r => r.id === videoId);
    if (!row) return;
    const before = row.posting_datum ?? null;
    const day = parseDateOnly(before);
    if ((day ? formatDateLocal(day) : null) === (iso || null)) return;
    this.gen += 1;
    this._setzeDatum(videoId, iso);
    try {
      await savePostingDatum(videoId, iso);
    } catch (err) {
      console.error('Kampagne: Posting-Datum konnte nicht gespeichert werden', err);
      if (this.destroyed) return;
      this._setzeDatum(videoId, before);
      toast('error', 'Posting-Datum konnte nicht gespeichert werden.');
    }
  }

  _setzeDatum(videoId, iso) {
    this.rows = mitPostingDatum(this.rows, videoId, iso);
    this._neuesModell();
    this._render();
  }
}

installKalenderWeitere(KampagneKalender.prototype);
installKalenderProduktionen(KampagneKalender.prototype);
installKalenderPdf(KampagneKalender.prototype);
installKalenderPdfZeitraum(KampagneKalender.prototype);

/**
 * Ohne `produktionen` lädt der Kalender sie selbst. `rechtsEl` steht rechts in der Leiste hinter dem Zähler,
 * einmal eingehängt und nie neu gebaut (Zustand darin bleibt).
 * @param {HTMLElement} pane - `[data-kampagne-sicht-pane="kalender"]` bzw. `[data-vb-kalender]`
 * @param {{
 *   kampagneId: string, produktionen?: object[]|null, team?: boolean, suche?: boolean,
 *   start?: { modus: string, datum: string|null, dichte: string }, scope?: () => object,
 *   rechtsEl?: HTMLElement, onState?: (state: object) => void, oeffne?: (eintrag: object) => void
 * }} opts
 * @returns {{ show: () => void, hide: () => void, destroy: () => void, reload: () => Promise<void>,
 *   setSuche: (q: string) => void, aktualisiere: () => void }}
 */
export function createKampagneKalender(pane, opts) {
  return new KampagneKalender(pane, opts);
}
