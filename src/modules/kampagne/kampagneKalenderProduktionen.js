// kampagneKalenderProduktionen.js
// Knopf „Produktionen“ der Kalender-Leiste mit Popover (Paper „Kampagne · 00 Übersicht · Kalender ·
// Produktionen offen“): je Produktion anzeigen oder ausblenden und eine der acht Farben wählen. Beides wirkt
// sofort auf Kalender, Liste und PDF (das PDF liest Farbe und Auswahl aus dem Modell). Die Farbwahl des Teams
// liegt an der Produktion (produktion.farbe) und gilt damit überall. Kunden dürfen die Produktion nicht ändern:
// ihre Wahl gilt bis zum Neuladen. Das Popover wird nur angeglichen, nicht neu gezeichnet: der Fokus bleibt auf
// Checkbox bzw. Farbe.

import { escapeHtml as esc } from '../../core/format.js';
import { icon } from '../../core/icons/IconSystem.js';
import { speichereProduktionFarben } from './kampagneKalenderDaten.js';
import { PRODUKTION_FARBEN } from './kampagneKalenderModell.js';
import { oeffneLeistenPopover } from './kampagneKalenderPopover.js';

const TITEL_ID = 'kk-produktionen-titel';
const MAX_PUNKTE = 4;
const FARB_NAMEN = ['Marke', 'Cyan', 'Lila', 'Bernstein', 'Blau', 'Grün', 'Orange', 'Rot'];

const idVon = (wert) => wert || null;
const toast = (type, text) => window.toastSystem?.show?.(text, type);

/** „Alle 4 Produktionen“ bzw. „2 von 4 Produktionen“. */
export function produktionenText(produktionen, ausgeblendet) {
  const n = produktionen.length;
  const an = produktionen.filter(p => !ausgeblendet.has(p.id)).length;
  if (an === n) return n === 1 ? '1 Produktion' : `Alle ${n} Produktionen`;
  return `${an} von ${n} ${n === 1 ? 'Produktion' : 'Produktionen'}`;
}

function knopfInhalt(produktionen, ausgeblendet) {
  const punkte = produktionen.filter(p => !ausgeblendet.has(p.id)).slice(0, MAX_PUNKTE)
    .map(p => `<span class="kk-produktionen__punkt" style="--kk-dot:${p.farbe.dot}"></span>`).join('');
  const text = produktionen.length ? produktionenText(produktionen, ausgeblendet) : 'Produktionen';
  return `${punkte ? `<span class="kk-produktionen__punkte" aria-hidden="true">${punkte}</span>` : ''}<span>${esc(text)}</span>${icon('chevron-down', { className: 'kk-produktionen__chevron' })}`;
}

/** Knopf in der Leiste; Inhalt und Sperre setzt `_renderProduktionenKnopf`. */
export function produktionenKnopfHtml() {
  return `<button type="button" class="mdc-btn mdc-btn--secondary kk-produktionen" data-kk-produktionen aria-haspopup="dialog" aria-expanded="false" disabled>${knopfInhalt([], new Set())}</button>`;
}

function farbenHtml(p, zeile) {
  if (p.id === null) return '<span class="kk-produktion__farben" aria-hidden="true"></span>';
  const aktiv = PRODUKTION_FARBEN.indexOf(p.farbe);
  const farben = PRODUKTION_FARBEN.map((f, i) => `
    <label class="kk-farbe" title="${FARB_NAMEN[i]}">
      <input type="radio" name="kk-farbe-${zeile}" value="${i}" aria-label="${FARB_NAMEN[i]}"${i === aktiv ? ' checked' : ''}>
      <span class="kk-farbe__punkt" style="--kk-dot:${f.dot}"></span>
    </label>`).join('');
  return `<div class="kk-produktion__farben" role="radiogroup" aria-label="Farbe für ${esc(p.name)}">${farben}</div>`;
}

function zeileHtml(p, zeile, ausgeblendet) {
  const an = !ausgeblendet.has(p.id);
  return `
    <li class="kk-produktion${an ? '' : ' is-aus'}" data-kk-produktion="${esc(p.id ?? '')}" style="--kk-dot:${p.farbe.dot}">
      <label class="kk-produktion__wahl">
        <input type="checkbox" data-kk-sichtbar${an ? ' checked' : ''}>
        <span class="kk-produktion__name"><span class="kk-produktion__dot" aria-hidden="true"></span><span>${esc(p.name)}</span></span>
      </label>
      <span class="kk-produktion__zahl" title="${p.anzahl} Videos">${p.anzahl}</span>
      ${farbenHtml(p, zeile)}
    </li>`;
}

function popoverHtml(produktionen, ausgeblendet) {
  return `
    <div class="kk-popover__kopf">
      <div class="kk-popover__titelblock">
        <h3 class="kk-popover__titel" id="${TITEL_ID}">Produktionen im Kalender</h3>
        <p class="kk-popover__text">Anzeigen und Farbe wählen. Gilt auch im PDF.</p>
      </div>
      <div class="kk-popover__links">
        <button type="button" class="kk-popover__link" data-kk-alle>Alle</button>
        <button type="button" class="kk-popover__link" data-kk-keine>Keine</button>
      </div>
    </div>
    <ul class="kk-produktionen__liste">${produktionen.map((p, i) => zeileHtml(p, i, ausgeblendet)).join('')}</ul>
    <div class="kk-popover__fuss">
      <span class="kk-popover__text">Wirkt sofort</span>
      <button type="button" class="kk-popover__link" data-kk-farben-zurueck>Farben zurücksetzen</button>
    </div>`;
}

export function installKalenderProduktionen(proto) {
  Object.assign(proto, {
    _bindeProduktionen() {
      this.produktionenBtn = this.pane.querySelector('[data-kk-produktionen]');
      this.produktionenBtn?.addEventListener('click', () => {
        if (this.produktionenPop) this._schliesseProduktionen();
        else this._oeffneProduktionen();
      }, { signal: this.abort.signal });
    },

    _renderProduktionenKnopf() {
      const btn = this.produktionenBtn;
      if (!btn) return;
      const liste = this.modell.produktionen;
      btn.disabled = !liste.length;
      btn.innerHTML = knopfInhalt(liste, this.ausgeblendet);
      if (!liste.length) this._schliesseProduktionen();
      else this._syncProduktionenPopover();
    },

    _oeffneProduktionen() {
      this._schliesseWeitere();
      this.produktionenPop = oeffneLeistenPopover({
        pane: this.pane,
        knopf: this.produktionenBtn,
        klasse: 'kk-popover--produktionen',
        titelId: TITEL_ID,
        html: popoverHtml(this.modell.produktionen, this.ausgeblendet),
        onZu: () => { this.produktionenPop = null; }
      });
      const { el } = this.produktionenPop;
      el.addEventListener('change', e => this._onProduktionWahl(e));
      el.addEventListener('click', e => this._onProduktionenAktion(e));
    },

    _schliesseProduktionen() {
      this.produktionenPop?.schliesse();
    },

    _onProduktionWahl(e) {
      const zeile = e.target.closest('[data-kk-produktion]');
      if (!zeile) return;
      const id = idVon(zeile.dataset.kkProduktion);
      if (e.target.matches('[data-kk-sichtbar]')) {
        if (e.target.checked) this.ausgeblendet.delete(id);
        else this.ausgeblendet.add(id);
        this._render();
        return;
      }
      if (e.target.type === 'radio') void this._setzeFarben({ [id]: Number(e.target.value) });
    },

    _onProduktionenAktion(e) {
      if (e.target.closest('[data-kk-alle]')) {
        this.ausgeblendet.clear();
        this._render();
      } else if (e.target.closest('[data-kk-keine]')) {
        this.modell.produktionen.forEach(p => this.ausgeblendet.add(p.id));
        this._render();
      } else if (e.target.closest('[data-kk-farben-zurueck]')) {
        void this._setzeFarben(Object.fromEntries((this.produktionen || []).map(p => [p.id, null])));
      }
    },

    /**
     * Farben sofort zeigen, das Team speichert sie zusätzlich an den Produktionen (null = automatisch).
     * Bei einem Fehler springen die Farben zurück.
     */
    async _setzeFarben(aenderungen) {
      const zurueck = Object.fromEntries(Object.keys(aenderungen).map(id => [id, this.farben[id]]));
      this.farben = { ...this.farben, ...aenderungen };
      this._neuesModell();
      this._render();
      if (!this.team) return;
      try {
        await speichereProduktionFarben(aenderungen);
      } catch (err) {
        console.error('Kampagne: Produktionsfarbe konnte nicht gespeichert werden', err);
        if (this.destroyed) return;
        this.farben = { ...this.farben, ...zurueck };
        this._neuesModell();
        this._render();
        toast('error', 'Farbe konnte nicht gespeichert werden.');
      }
    },

    /** Checkboxen, Farben und Punkte dem Modell angleichen, ohne die Zeilen neu zu bauen. */
    _syncProduktionenPopover() {
      const el = this.produktionenPop?.el;
      if (!el) return;
      const nachId = new Map(this.modell.produktionen.map(p => [p.id, p]));
      el.querySelectorAll('[data-kk-produktion]').forEach((zeile) => {
        const p = nachId.get(idVon(zeile.dataset.kkProduktion));
        if (!p) return;
        const an = !this.ausgeblendet.has(p.id);
        zeile.classList.toggle('is-aus', !an);
        zeile.style.setProperty('--kk-dot', p.farbe.dot);
        zeile.querySelector('[data-kk-sichtbar]').checked = an;
        const aktiv = String(PRODUKTION_FARBEN.indexOf(p.farbe));
        zeile.querySelectorAll('input[type="radio"]').forEach((r) => { r.checked = r.value === aktiv; });
      });
    }
  });
}
