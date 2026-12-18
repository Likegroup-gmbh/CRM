// Drawer "Creator anschreiben" (Creator-Anfrage, ADR 0086). Links das Template (Text), rechts die
// Einstellungen: Empfänger (gefiltert, vorausgewählt, Management-Einträge gebündelt). Ein Klick sendet.
// Inline-Mail, Vorlagen und Senden liegen in creatorAnfrageAktionen.js.

import { escapeHtml } from '../../core/format.js';
import { ladeBasis } from '../../../supabase/functions/_shared/creator-anfrage/kontext.ts';
import {
  baueZeilen,
  filterOptionen,
  FILTER_BEREIT,
  ladeAnfrageDaten,
  MODUS_ANFRAGE,
  MODUS_NACHFASSEN,
  sichtbareZeilen,
  startAuswahl,
  zaehle,
} from './creatorAnfrageEmpfaenger.js';
import { onSegmentKeydown } from '../../core/components/SegmentSwitch.js';
import { bindFilterSelects, closeFilterSelects } from '../../core/filters/FilterSelect.js';
import { FILTER_ATTR, filterSchalterOptionen, renderEmpfaengerListe } from './creatorAnfrageListe.js';
import { ALLE_ATTRS, MODUS_ATTR, paintSchalter, TYP_ATTR } from './creatorAnfrageSchalter.js';
import { AnfrageTexte, ladeVorlagen } from './creatorAnfrageVorlagen.js';
import { installAnfrageAktionen } from './creatorAnfrageAktionen.js';

const DRAWER_ID = 'creator-anfrage-drawer';

export async function openCreatorAnfrage({ liste, db, onSent } = {}) {
  const drawer = new CreatorAnfrageDrawer({ liste, db, onSent });
  await drawer.open();
  return drawer;
}

export class CreatorAnfrageDrawer {
  constructor({ liste, db = null, onSent = null }) {
    this.liste = liste;
    this.db = db || window.supabase;
    this.onSent = onSent;
    this.modus = MODUS_ANFRAGE;
    this.filter = FILTER_BEREIT;
    this.suche = '';
    this.textTyp = 'creator';
    this.wahl = { management: {}, ansprechpartner: {} };
    this.auswahl = {};
    this.daten = { items: [], ctx: { creators: {}, creatorManagements: {}, managements: {}, ansprechpartner: {} }, stand: {} };
    this.basis = {};
    this.texte = new AnfrageTexte({ db: this.db });
    this.sending = false;
    this.panel = null;
    this.overlay = null;
    this._abort = null;
    this._shift = false;
    this._letzte = null;
  }

  async open() {
    this._build();
    try {
      await this._laden();
    } catch (err) {
      console.error('Creator-Anfrage laden fehlgeschlagen:', err);
      this._feedback(err.message || 'Laden fehlgeschlagen', true);
      return;
    }
    if (!this.panel) return;
    this._paint();
  }

  async _laden() {
    const [daten, vorlagen, basis] = await Promise.all([
      ladeAnfrageDaten(this.db, this.liste.id),
      ladeVorlagen(this.db).catch(() => []),
      ladeBasis(this.db, this.liste.id).catch(() => null),
    ]);
    this.daten = daten;
    this.texte.vorlagen = vorlagen;
    this.basis = { ...(basis || { casting: this.liste?.name || '' }), mitarbeiter: window.currentUser?.name || '' };
    this.auswahl = {
      [MODUS_ANFRAGE]: startAuswahl(this._zeilen(MODUS_ANFRAGE), MODUS_ANFRAGE),
      [MODUS_NACHFASSEN]: startAuswahl(this._zeilen(MODUS_NACHFASSEN), MODUS_NACHFASSEN),
    };
  }

  close() {
    closeFilterSelects(this.panel);
    this._abort?.abort();
    this._abort = null;
    this.overlay?.remove();
    this.panel?.remove();
    this.overlay = null;
    this.panel = null;
  }

  _zeilen(modus = this.modus) {
    return baueZeilen({ ...this.daten, modus, wahl: this.wahl });
  }

  _sichtbar(zeilen = this._zeilen()) {
    return sichtbareZeilen(zeilen, { filter: this.filter, suche: this.suche, modus: this.modus });
  }

  get _set() {
    return this.auswahl[this.modus] || new Set();
  }

  // ─── Render ───────────────────────────────────────────────

  _build() {
    document.getElementById(`${DRAWER_ID}-overlay`)?.remove();
    document.getElementById(DRAWER_ID)?.remove();
    this._abort = new AbortController();
    const { signal } = this._abort;

    this.overlay = document.createElement('div');
    this.overlay.className = 'drawer-overlay';
    this.overlay.id = `${DRAWER_ID}-overlay`;
    this.panel = document.createElement('div');
    this.panel.className = 'drawer-panel anschreiben-drawer creator-anfrage-drawer';
    this.panel.id = DRAWER_ID;
    this.panel.setAttribute('role', 'dialog');
    this.panel.innerHTML = `
      <div class="drawer-header">
        <div>
          <span class="drawer-title">Creator anschreiben</span>
          ${this.liste?.name ? `<p class="drawer-subtitle">${escapeHtml(this.liste.name)}</p>` : ''}
        </div>
        <div class="creator-anfrage-kopf">
          <div data-modus-host></div>
          <button type="button" class="drawer-close-btn" data-action="close" aria-label="Schließen">&times;</button>
        </div>
      </div>
      <div class="drawer-body creator-anfrage-body">
        <section class="creator-anfrage-spalte creator-anfrage-spalte--text">
          <div class="creator-anfrage-text-kopf" data-text-reiter></div>
          <div data-text-panel></div>
        </section>
        <section class="creator-anfrage-spalte creator-anfrage-spalte--einstellungen">
          <div class="creator-anfrage-leiste">
            <div data-filter-host></div>
            <input type="search" class="search-input-field creator-anfrage-suche" data-suche placeholder="Name, Mail oder Management" aria-label="Empfänger suchen">
          </div>
          <div data-liste><p class="anschreiben-hint">Empfänger werden geladen …</p></div>
        </section>
      </div>
      <div class="drawer-footer">
        <span class="creator-anfrage-summe" data-summe></span>
        <span class="anschreiben-feedback" data-feedback hidden></span>
        <button type="button" class="mdc-btn mdc-btn--secondary" data-action="close">Abbrechen</button>
        <button type="button" class="mdc-btn" data-action="send" disabled>Senden</button>
      </div>`;
    document.body.appendChild(this.overlay);
    document.body.appendChild(this.panel);
    requestAnimationFrame(() => this.panel?.classList.add('show'));

    const merkeShift = (e) => { this._shift = e.shiftKey; };
    this.overlay.addEventListener('click', () => this.close(), { signal });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.close(); }, { signal });
    this.panel.addEventListener('mousedown', merkeShift, { signal, capture: true });
    this.panel.addEventListener('keydown', merkeShift, { signal, capture: true });
    this.panel.addEventListener('keydown', (e) => {
      for (const attr of [FILTER_ATTR, ...ALLE_ATTRS]) if (onSegmentKeydown(e, { attr })) return;
    }, { signal });
    bindFilterSelects(this.panel, { signal });
    this.panel.addEventListener('click', (e) => this._onClick(e), { signal });
    this.panel.addEventListener('change', (e) => this._onChange(e), { signal });
    this.panel.addEventListener('input', (e) => this._onInput(e), { signal });
  }

  _paint() {
    if (!this.panel) return;
    const nachfassen = startAuswahl(this._zeilen(MODUS_NACHFASSEN), MODUS_NACHFASSEN).size;
    paintSchalter(this.panel.querySelector('[data-modus-host]'), {
      id: 'Art der Anfrage',
      attr: MODUS_ATTR,
      value: this.modus,
      options: [
        { value: MODUS_ANFRAGE, label: 'Neue Anfrage' },
        { value: MODUS_NACHFASSEN, label: `Nachfassen (${nachfassen})` },
      ],
    });
    this._paintListe();
    this._paintTexte();
  }

  _paintListe() {
    const host = this.panel?.querySelector('[data-liste]');
    if (!host) return;
    const spalte = host.closest('.creator-anfrage-spalte');
    const scroll = spalte.scrollTop;
    const zeilen = this._zeilen();
    this._paintFilter(zeilen);
    host.innerHTML = renderEmpfaengerListe({
      zeilen: this._sichtbar(zeilen),
      alle: zeilen,
      auswahl: this._set,
      ctx: this.daten.ctx,
      wahl: this.wahl,
      modus: this.modus,
      filter: this.filter,
      suche: this.suche,
    });
    host.querySelectorAll('[data-teil]').forEach((box) => { box.indeterminate = true; });
    spalte.scrollTop = scroll;
    this._paintSumme();
  }

  _paintFilter(zeilen) {
    paintSchalter(this.panel.querySelector('[data-filter-host]'), {
      id: 'Empfänger filtern',
      attr: FILTER_ATTR,
      value: this.filter,
      options: filterSchalterOptionen(filterOptionen(zeilen, this.modus)),
    });
  }

  _paintTypSchalter(zahl) {
    paintSchalter(this.panel.querySelector('[data-text-reiter]'), {
      id: 'Text für',
      attr: TYP_ATTR,
      value: this.textTyp,
      options: this.texte.reiterOptionen(zahl),
    });
  }

  _paintTexte() {
    const zahl = zaehle(this._zeilen(), this._set);
    if (!zahl[this.textTyp] && zahl[this.textTyp === 'creator' ? 'management' : 'creator']) {
      this.textTyp = this.textTyp === 'creator' ? 'management' : 'creator';
    }
    this._paintTypSchalter(zahl);
    this.panel.querySelector('[data-text-panel]').innerHTML = this.texte.renderPanel(this.modus, this.textTyp, this._vorschau(zahl));
  }

  _vorschau(zahl = zaehle(this._zeilen(), this._set)) {
    const mail = zahl.mails.find((m) => m.typ === this.textTyp);
    return this.texte.vorschau(this.modus, this.textTyp, mail, this.basis);
  }

  _paintSumme() {
    const zahl = zaehle(this._zeilen(), this._set);
    const summe = this.panel.querySelector('[data-summe]');
    const teile = [];
    if (zahl.creator) teile.push(`${zahl.creator} an Creator`);
    if (zahl.management) teile.push(`${zahl.management} an Managements`);
    summe.textContent = zahl.eintraege ? `${zahl.eintraege} Creator · ${teile.join(' · ')}` : 'Niemand ausgewählt';
    const btn = this.panel.querySelector('[data-action="send"]');
    btn.disabled = this.sending || !zahl.mails.length;
    btn.textContent = this.sending ? 'Wird gesendet …' : `${zahl.mails.length} ${zahl.mails.length === 1 ? 'Mail' : 'Mails'} senden`;
    this._paintTypSchalter(zahl);
  }

  _feedback(text, isError = false) {
    const el = this.panel?.querySelector('[data-feedback]');
    if (!el) return;
    el.hidden = !text;
    el.textContent = text || '';
    el.classList.toggle('is-error', isError);
  }

  // ─── Events ───────────────────────────────────────────────

  async _onClick(e) {
    const action = e.target.closest('[data-action]')?.dataset.action;
    const modus = e.target.closest(`[${MODUS_ATTR}-opt]`)?.dataset.value;
    const filter = e.target.closest(`[${FILTER_ATTR}-opt]`)?.dataset.value;
    const textTyp = e.target.closest(`[${TYP_ATTR}-opt]`)?.dataset.value;
    if (action === 'close') return this.close();
    if (action === 'send') return this._send();
    if (modus && modus !== this.modus) {
      this.modus = modus;
      this.filter = FILTER_BEREIT;
      this._letzte = null;
      this.texte.neuOffen = false;
      return this._paint();
    }
    if (filter && filter !== this.filter) {
      this.filter = filter;
      this._letzte = null;
      return this._paintListe();
    }
    if (textTyp && textTyp !== this.textTyp) {
      this.textTyp = textTyp;
      this.texte.neuOffen = false;
      return this._paintTexte();
    }
    if (action?.startsWith('vorlage-')) return this._vorlageAktion(action);
  }

  /** Shift-Klick: alle sichtbaren Zeilen zwischen letztem und aktuellem Klick bekommen denselben Wert. */
  _toggleZeile(id, an) {
    const ids = this._sichtbar().map((z) => z.id);
    const von = this._shift && this._letzte ? ids.indexOf(this._letzte) : -1;
    const bis = ids.indexOf(id);
    const bereich = von >= 0 && bis >= 0 ? ids.slice(Math.min(von, bis), Math.max(von, bis) + 1) : [id];
    for (const row of bereich) if (an) this._set.add(row); else this._set.delete(row);
    this._letzte = id;
  }

  async _onChange(e) {
    const t = e.target;
    if (t.matches('[data-zeile]')) {
      this._toggleZeile(t.dataset.zeile, t.checked);
      return this._nachAuswahl();
    }
    if (t.matches('[data-alle]')) {
      for (const z of this._sichtbar()) if (t.checked) this._set.add(z.id); else this._set.delete(z.id);
      return this._nachAuswahl();
    }
    // System-Dropdowns (FilterSelect): das Attribut sitzt am Wrapper, der Wert am versteckten Input.
    if (t.type === 'hidden') {
      const management = t.closest('[data-management-wahl]');
      const ap = t.closest('[data-ap-wahl]');
      if (management) this.wahl.management[management.dataset.managementWahl] = t.value;
      else if (ap) this.wahl.ansprechpartner[ap.dataset.apWahl] = t.value;
      else if (t.closest('[data-vorlage-select]')) {
        this.texte.waehleVorlage(this.modus, this.textTyp, t.value);
        return this._paintTexte();
      }
      return this._nachAuswahl();
    }
    if (t.matches('[data-mail-fuer]')) return this._speichereMail(t);
  }

  _onInput(e) {
    const t = e.target;
    if (t.matches('[data-suche]')) {
      this.suche = t.value;
      this._letzte = null;
      return this._paintListe();
    }
    if (!t.matches('[data-betreff], [data-body]')) return;
    this.texte.setze(this.modus, this.textTyp, t.matches('[data-betreff]') ? { betreff: t.value } : { body: t.value });
    const vorschau = this._vorschau();
    const box = this.panel.querySelector('.creator-anfrage-vorschau');
    if (box && vorschau) {
      box.querySelector('.creator-anfrage-vorschau__betreff').textContent = vorschau.betreff;
      box.querySelector('.creator-anfrage-vorschau__text').textContent = vorschau.body;
    }
    const speichern = this.panel.querySelector('[data-action="vorlage-speichern"]');
    const aktuell = this.texte.vorlagen.find((v) => v.id === this.texte.text(this.modus, this.textTyp).vorlageId);
    if (speichern) speichern.disabled = !(this.texte.eigeneVorlage(aktuell) && this.texte.istGeaendert(this.modus, this.textTyp));
  }

  _nachAuswahl() {
    this._paintListe();
    this._paintTexte();
  }
}

installAnfrageAktionen(CreatorAnfrageDrawer.prototype);
