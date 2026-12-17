// SharePopover.js
// Das Teilen-Dropdown aller Seiten (Paper „Teilen · Dropdown V2“): 340 px, rechtsbündig am Teilen-Knopf.
// Ansichten: Formular (Zugang Mit/Ohne Code, Rechte, Gültig, Einladen), Ergebnis (Link bzw. Link + Code,
// der Code nur jetzt sichtbar) und Zugänge (Liste mit ⋯, Link jederzeit kopierbar). Welche Zugangsarten
// und Rechte es gibt, steht in shareKonfig.js; der Server erzwingt dieselben Regeln. Optik in share-popover.css.

import { kopieren, textKopieren } from '../ablage/linkKopieren.js';
import { escapeHtml } from '../format.js';
import { tableSelect } from './TableSelect.js';
import { fokussiereErstes, oeffneAnkerPopover } from './AnkerPopover.js';
import { bindTeilenKnoepfe, teilenAdapter } from './shareTeilenKnopf.js';
import { installSharePopoverForm } from './sharePopoverForm.js';
import { installSharePopoverErgebnis } from './sharePopoverErgebnis.js';
import { installSharePopoverZugaenge } from './sharePopoverZugaenge.js';
import { installSharePopoverAktionen } from './sharePopoverAktionen.js';
import { regelFuer, ressourceText } from '../../modules/share/shareKonfig.js';

const TITEL_ID = 'share-popover-titel';
const KOPIERT_MS = 1200;
const SPALTEN_REST = 'label, rechte, created_at, last_access_at, expires_at, ends_with_kampagne, share_participants(id, name, last_seen_at)';
const SHARE_SPALTEN = `id, token, zugangsart, link_abrufbar, ${SPALTEN_REST}`;
// Fehlt die Migration 20270121 (link_abrufbar), scheitert die ganze Abfrage mit 42703 und die Liste
// wäre leer. Die Datenbank ist für v1 und v2 dieselbe, also lädt das Popover dann ohne die Spalte.
const SHARE_SPALTEN_OHNE_ABRUFBAR = `id, token, zugangsart, ${SPALTEN_REST}`;

function spalteFehlt(error) {
  return error?.code === '42703' || /link_abrufbar/.test(error?.message || '');
}

export class SharePopover {
  constructor() {
    this.popover = null;
    this.ctx = null;
    this._ac = null;
    this._gen = 0;
  }

  get el() {
    return this.popover?.el || null;
  }

  istOffenFuer(anker) {
    return Boolean(this.popover && this.anker === anker);
  }

  /** Öffnet das Dropdown am Knopf. Ein zweiter Klick auf denselben Knopf schließt es. */
  async open({ anker, knopf = anker, entityType, entityId = '', entityName = '', ausMenue = false }) {
    if (!window.isInternal?.() || !regelFuer(entityType)) return;
    if (this.istOffenFuer(anker)) {
      this.close();
      return;
    }
    this.close();
    const gen = ++this._gen;
    const adapter = teilenAdapter(entityType);
    let ctx = { entityType, entityId, entityName, adapter, createExtra: {}, resendExtra: {} };
    if (adapter?.vorbereiten) {
      const vorbereitet = await adapter.vorbereiten(knopf);
      if (!vorbereitet || gen !== this._gen) return;
      ctx = { ...ctx, ...vorbereitet };
    }
    if (!ctx.entityId) return;

    this.anker = anker;
    this.ctx = ctx;
    this.resetZustand();
    this.popover = oeffneAnkerPopover({
      anker,
      klasse: 'share-popover',
      titelId: TITEL_ID,
      aria: !ausMenue,
      onZu: () => this.aufraeumen(),
    });
    this._ac = new AbortController();
    this.bind(this._ac.signal);
    tableSelect.init();
    this.zeige('form');
    fokussiereErstes(this.el);
    this.loadShares();
  }

  close() {
    this.popover?.schliesse();
  }

  aufraeumen() {
    this.formAufraeumen?.();
    this.closeRowMail?.();
    this._ac?.abort();
    this._ac = null;
    this.popover = null;
    this.anker = null;
  }

  resetZustand() {
    this.ansicht = 'form';
    this.shares = [];
    this.codes = {};
    this.links = {};
    this.ergebnis = null;
    this.rowMail = null;
    this._sending = false;
    this.resetForm();
  }

  titel() {
    return `${ressourceText(this.ctx.entityType).titel} teilen`;
  }

  kopfHtml({ titel = this.titel(), sub = this.ctx.entityName, links = '', rechts = '' } = {}) {
    return `
      <div class="share-popover__kopf">
        ${links}
        <div class="share-popover__kopf-text">
          <h3 class="share-popover__titel" id="${TITEL_ID}">${escapeHtml(titel)}</h3>
          ${sub ? `<p class="share-popover__sub" title="${escapeHtml(sub)}">${escapeHtml(sub)}</p>` : ''}
        </div>
        ${rechts}
      </div>`;
  }

  /** Ansicht wechseln und neu zeichnen. Der Fokus bleibt im Dropdown. */
  zeige(ansicht) {
    if (!this.el) return;
    this.formAufraeumen?.();
    this.closeRowMail?.();
    this.ansicht = ansicht;
    if (ansicht === 'ergebnis') this.el.innerHTML = this.ergebnisHtml();
    else if (ansicht === 'zugaenge') this.el.innerHTML = this.zugaengeHtml();
    else {
      this.el.innerHTML = this.formHtml();
      this.formMontieren();
    }
    this.popover?.platziere();
  }

  bind(signal) {
    this.el.addEventListener('click', (e) => {
      const ziel = e.target.closest('[data-sp]');
      if (!ziel || !this.el.contains(ziel)) return;
      e.preventDefault();
      this.aktion(ziel.dataset.sp, ziel);
    }, { signal });
    this.el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || this.ansicht !== 'form') return;
      e.preventDefault();
      this.submit();
    }, { signal });
    this.bindZugaenge(signal);
    this.bindForm(signal);
  }

  aktion(name, ziel) {
    if (name === 'submit') this.submit();
    else if (name === 'konto-link') this.kopiereKontoLink(ziel);
    else if (name === 'zugaenge') this.zeige('zugaenge');
    else if (name === 'zurueck' || name === 'weiterer') this.zeige(this.limitErreicht() ? 'zugaenge' : 'form');
    else if (name === 'copy') this.copy(ziel.dataset.text, ziel);
    else if (name === 'link-holen') this.linkHolen(ziel.dataset.shareId, ziel);
    else if (name === 'zusatz') this.ctx.adapter?.zusatz?.onKlick?.(this.anker, this.ctx, this);
  }

  /** Ressourcen mit `maxZugaenge` (Skript-Paket: einer) bieten keinen weiteren Zugang an. */
  limitErreicht() {
    const max = regelFuer(this.ctx?.entityType)?.maxZugaenge;
    return Boolean(max) && this.shares.length >= max;
  }

  sharesAbfragen(spalten) {
    return window.supabase
      .from('list_shares')
      .select(spalten)
      .eq('entity_type', this.ctx.entityType)
      .eq('entity_id', this.ctx.entityId)
      .is('revoked_at', null)
      .order('created_at', { ascending: false });
  }

  async loadShares() {
    const gen = this._gen;
    let { data, error } = await this.sharesAbfragen(SHARE_SPALTEN);
    if (error && spalteFehlt(error)) ({ data, error } = await this.sharesAbfragen(SHARE_SPALTEN_OHNE_ABRUFBAR));
    if (gen !== this._gen || !this.el) return;
    this.sharesFehler = Boolean(error);
    this.shares = data || [];
    this.sharesAktualisiert();
  }

  /** Kopf-Knopf „N Zugänge“ und die Liste nachziehen, ohne das Formular neu zu bauen. */
  sharesAktualisiert() {
    if (this.ansicht === 'zugaenge' || (this.ansicht === 'form' && this.limitErreicht())) {
      this.zeige('zugaenge');
      return;
    }
    const slot = this.el?.querySelector('[data-sp-zugaenge-slot]');
    if (slot) slot.innerHTML = this.zugaengeKnopfHtml();
  }

  /** Beschriftete Knöpfe zeigen kurz „Kopiert“, reine Icon-Knöpfe melden per Toast. */
  async copy(text, btn, meldung = 'Kopiert.') {
    if (!text) return false;
    if (!(await textKopieren(text)) && !(await kopieren(text))) {
      window.toastSystem?.warning('Kopieren fehlgeschlagen.');
      return false;
    }
    this.kopiertAnzeigen(btn, meldung);
    return true;
  }

  kopiertAnzeigen(btn, meldung = 'Kopiert.') {
    const label = btn?.querySelector('[data-copy-label]');
    if (!label) {
      btn?.classList.add('is-copied');
      setTimeout(() => btn?.classList.remove('is-copied'), KOPIERT_MS);
      window.toastSystem?.success(meldung);
      return;
    }
    label.dataset.text ??= label.textContent;
    label.textContent = 'Kopiert';
    setTimeout(() => { label.textContent = label.dataset.text; }, KOPIERT_MS);
  }
}

installSharePopoverForm(SharePopover.prototype);
installSharePopoverErgebnis(SharePopover.prototype);
installSharePopoverZugaenge(SharePopover.prototype);
installSharePopoverAktionen(SharePopover.prototype);

export const sharePopover = new SharePopover();

if (typeof window !== 'undefined') {
  bindTeilenKnoepfe((opts) => sharePopover.open(opts));
}
