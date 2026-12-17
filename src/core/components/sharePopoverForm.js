// Formular des Teilen-Dropdowns: Zugang (Mit/Ohne Code), Rechte, Gültig, Einladen per Mail.
// Mixin für SharePopover. Ohne Code sind die Rechte fest „Nur ansehen“; mit nur einer erlaubten
// Zugangsart gibt es kein Segment, nur die Zeile „Zugang: Mit Code“.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';
import { renderSeitenButton } from './SeitenButton.js';
import { bindSegmentSwitches, renderSegmentSwitch, syncSegmentThumbs } from './SegmentSwitch.js';
import { renderTableSelect } from './TableSelect.js';
import { mountShareEmailField } from './shareEmailField.js';
import { shareApi } from '../../modules/share/shareApi.js';
import { accountListUrl, renderRecipientPlanGrouped } from '../../modules/share/shareRecipientPlan.js';
import { standardZugangsName } from '../../modules/share/shareZugangsName.js';
import {
  RECHTE_TEXT, ZUGANGSART_TEXT, rechteFuer, regelFuer, ressourceText, startZugangsart,
} from '../../modules/share/shareKonfig.js';

export const SEGMENT_ID = 'share-zugangsart';
export const RECHTE_FIELD = 'share-pop-rechte';
export const GUELTIG_FIELD = 'share-pop-gueltig';
const LEERER_PLAN = { listLink: [], guest: [], blocked: [] };
const KEINE_ZUORDNUNG = 'Keine Mail. Zuerst Unternehmen oder Marke zuordnen.';
const TAG_MS = 24 * 60 * 60 * 1000;

/** Ressourcen ohne Kampagne können nicht „mit der Kampagne enden“. */
const OHNE_KAMPAGNE = new Set(['creator_list']);

export function gueltigOptionen(entityType) {
  return [
    ...(OHNE_KAMPAGNE.has(entityType) ? [] : [{ value: 'kampagne', label: 'Endet mit Kampagne' }]),
    { value: 'ohne', label: 'Ohne Ablauf' },
    { value: '30', label: '30 Tage' },
    { value: '7', label: '7 Tage' },
  ];
}

export function gueltigWerte(gueltig, jetzt = Date.now()) {
  if (gueltig === 'kampagne') return { expiresAt: null, endsWithKampagne: true };
  const tage = Number(gueltig);
  if (tage > 0) return { expiresAt: new Date(jetzt + tage * TAG_MS).toISOString(), endsWithKampagne: false };
  return { expiresAt: null, endsWithKampagne: false };
}

export function hinweisText(entityType, zugangsart) {
  const { titel, artikel } = ressourceText(entityType);
  return zugangsart === 'link'
    ? `Jeder mit dem Link sieht ${artikel} ${titel} ohne Anmeldung, nur zum Ansehen. Keine anderen Seiten, kein Konto. Wer ihn weiterleitet, gibt den Zugang weiter.`
    : 'Gäste öffnen den Link und geben den 6-stelligen Code und ihren Namen ein. Den Code schickst du separat, nie in derselben Mail.';
}

export function installSharePopoverForm(proto) {
  Object.assign(proto, {
    resetForm() {
      const { entityType } = this.ctx || {};
      this.form = {
        zugangsart: startZugangsart(entityType),
        rechte: this.ctx?.startRechte || 'ansehen',
        gueltig: gueltigOptionen(entityType)[0].value,
        emails: [],
      };
      this.plan = { ...LEERER_PLAN };
      this._planGen = 0;
    },

    zugaengeKnopfHtml() {
      const n = this.shares.length;
      if (!n) return '';
      return `<button type="button" class="share-popover__zugaenge-knopf" data-sp="zugaenge">
        ${n} ${n === 1 ? 'Zugang' : 'Zugänge'}${icon('chevron-right')}</button>`;
    },

    zugangZeile() {
      const arten = regelFuer(this.ctx.entityType).zugangsarten;
      if (arten.length < 2) return `<span class="share-popover__fest">${escapeHtml(ZUGANGSART_TEXT[arten[0]])}</span>`;
      return renderSegmentSwitch({
        id: SEGMENT_ID,
        options: ['code', 'link'].filter((a) => arten.includes(a)).map((value) => ({ value, label: ZUGANGSART_TEXT[value] })),
        value: this.form.zugangsart,
      });
    },

    rechteZeile() {
      const rechte = rechteFuer(this.ctx.entityType, this.form.zugangsart);
      if (rechte.length < 2) {
        return `<span class="share-popover__fest">${icon('gesperrt')}${escapeHtml(RECHTE_TEXT[rechte[0]])}</span>`;
      }
      return renderTableSelect({
        field: RECHTE_FIELD,
        itemId: 'neu',
        input: RECHTE_FIELD,
        value: this.form.rechte,
        options: rechte.map((value) => ({ value, label: RECHTE_TEXT[value] })),
      });
    },

    gueltigZeile() {
      return renderTableSelect({
        field: GUELTIG_FIELD,
        itemId: 'neu',
        input: GUELTIG_FIELD,
        value: this.form.gueltig,
        options: gueltigOptionen(this.ctx.entityType),
      });
    },

    submitLabel() {
      const link = this.form.zugangsart === 'link';
      if (this._sending) return link ? 'Link wird erstellt …' : 'Wird erstellt …';
      if (!this.form.emails.length) return link ? 'Link erstellen' : 'Zugang erstellen';
      return link ? 'Link senden' : 'Zugang senden';
    },

    fussHtml() {
      const kontoUrl = accountListUrl(this.ctx.entityType, this.ctx.entityId, window.location.origin);
      return `
        <div class="share-popover__fuss" data-sp-fuss>
          ${kontoUrl ? `<button type="button" class="share-popover__textknopf" data-sp="konto-link" title="Für alle mit Konto: öffnet die normale Seite">
            ${icon('duplizieren')}<span data-copy-label>Link für Konten</span></button>` : '<span></span>'}
          ${renderSeitenButton({ label: this.submitLabel(), icon: 'link-kopieren', variant: 'main', disabled: this._sending, attrs: { 'data-sp': 'submit' } })}
        </div>`;
    },

    formHtml() {
      const zeile = (label, wert) => `<div class="share-popover__zeile"><dt>${escapeHtml(label)}</dt><dd>${wert}</dd></div>`;
      const zusatz = this.ctx.adapter?.zusatz;
      return `
        ${this.kopfHtml({ rechts: `<span data-sp-zugaenge-slot>${this.zugaengeKnopfHtml()}</span>` })}
        <div class="share-popover__inhalt">
          <dl class="share-popover__zeilen">
            ${zeile('Zugang', this.zugangZeile())}
            ${zeile('Rechte', `<span data-sp-rechte>${this.rechteZeile()}</span>`)}
            ${zeile('Gültig', this.gueltigZeile())}
            ${zusatz ? zeile(zusatz.titel, `<button type="button" class="share-popover__textknopf" data-sp="zusatz">${escapeHtml(zusatz.label(this.ctx))}</button>`) : ''}
          </dl>
          <p class="share-popover__hinweis" data-sp-hinweis>${icon('information-circle')}<span>${escapeHtml(hinweisText(this.ctx.entityType, this.form.zugangsart))}</span></p>
          <div class="share-popover__einladen">
            <span class="share-popover__abschnitt">Einladen <span class="share-popover__optional">optional</span></span>
            <div data-sp-email></div>
            <div class="share-recipient-plan" data-sp-plan></div>
          </div>
        </div>
        ${this.fussHtml()}`;
    },

    formMontieren() {
      const container = this.el?.querySelector('[data-sp-email]');
      if (container) {
        this.emailField = mountShareEmailField(container, {
          emails: this.form.emails,
          vorschlaege: this.ctx.vorschlaege || [],
          idPrefix: 'share-pop-email',
          placeholder: 'Name oder E-Mail …',
          onChange: (emails) => {
            this.form.emails = emails;
            this.fussNeu();
            this.refreshPlan();
          },
        });
      }
      renderRecipientPlanGrouped(this.el?.querySelector('[data-sp-plan]'), this.plan);
      syncSegmentThumbs(this.el);
    },

    formAufraeumen() {
      this.emailField?.destroy();
      this.emailField = null;
    },

    fussNeu() {
      const fuss = this.el?.querySelector('[data-sp-fuss]');
      if (!fuss) return;
      const neu = document.createElement('div');
      neu.innerHTML = this.fussHtml();
      fuss.replaceWith(neu.firstElementChild);
    },

    /** Zugangsart gewechselt: Rechte und Hinweis tauschen, Segment und Mail-Feld bleiben stehen. */
    zugangsartGewechselt(zugangsart) {
      this.form.zugangsart = zugangsart;
      const erlaubt = rechteFuer(this.ctx.entityType, zugangsart);
      if (!erlaubt.includes(this.form.rechte)) this.form.rechte = erlaubt[0];
      const rechte = this.el?.querySelector('[data-sp-rechte]');
      if (rechte) rechte.innerHTML = this.rechteZeile();
      const hinweis = this.el?.querySelector('[data-sp-hinweis] span');
      if (hinweis) hinweis.textContent = hinweisText(this.ctx.entityType, zugangsart);
      this.fussNeu();
      this.popover?.platziere();
    },

    bindForm(signal) {
      const loesen = bindSegmentSwitches(this.el, (id, wert) => {
        if (id === SEGMENT_ID) this.zugangsartGewechselt(wert);
      });
      signal.addEventListener('abort', loesen);
      document.addEventListener('table-select-change', (e) => {
        const { field, value, element } = e.detail || {};
        if (!this.el?.contains(element)) return;
        if (field === RECHTE_FIELD) this.form.rechte = value;
        else if (field === GUELTIG_FIELD) this.form.gueltig = value;
      }, { signal });
    },

    async refreshPlan() {
      const anfrage = ++this._planGen;
      const { entityType, entityId } = this.ctx;
      const plan = this.form.emails.length
        ? await shareApi.plan({ emails: this.form.emails, entityType, entityId })
        : { ...LEERER_PLAN };
      if (anfrage !== this._planGen || !this.el) return plan;
      this.plan = plan || { ...LEERER_PLAN };
      renderRecipientPlanGrouped(this.el.querySelector('[data-sp-plan]'), plan);
      this.popover?.platziere();
      return plan;
    },

    zugangsName(guest) {
      if (guest.length) return standardZugangsName(guest);
      if (this.form.zugangsart !== 'link') return standardZugangsName([]);
      return `Link ${this.shares.filter((s) => s.zugangsart === 'link').length + 1}`;
    },

    async kopiereKontoLink(btn) {
      const url = accountListUrl(this.ctx.entityType, this.ctx.entityId, window.location.origin);
      if (url) await this.copy(url, btn);
    },

    async submit() {
      if (this._sending || this.ansicht !== 'form') return;
      this.emailField?.commit({ warn: false });
      const { emails, zugangsart, rechte, gueltig } = this.form;
      const plan = emails.length ? await this.refreshPlan() : { ...LEERER_PLAN };
      if (emails.length && !plan) {
        window.toastSystem?.error('Empfänger konnten nicht geprüft werden.');
        return;
      }
      if (emails.length && !plan.guest.length && !plan.listLink.length) {
        window.toastSystem?.warning(KEINE_ZUORDNUNG);
        return;
      }
      const legtAn = !emails.length || plan.guest.length > 0;
      this._sending = true;
      this.fussNeu();
      try {
        const created = legtAn ? await shareApi.create({
          entityType: this.ctx.entityType,
          entityId: this.ctx.entityId,
          label: this.zugangsName(plan.guest),
          zugangsart,
          rechte,
          emails: plan.guest,
          ...gueltigWerte(gueltig),
          ...this.ctx.createExtra,
        }) : null;
        if (created && !created.shareId) {
          window.toastSystem?.error(created.fehler || 'Teilen fehlgeschlagen.');
          return;
        }
        const konten = await shareApi.sendAccountLinks({ entityType: this.ctx.entityType, entityId: this.ctx.entityId, emails: plan.listLink });
        const fehler = created?.fehler || konten.fehler;
        if (fehler) window.toastSystem?.warning(fehler);
        if (plan.blocked.length) window.toastSystem?.warning('Einige Adressen haben keine Zuordnung und bekommen keine Mail.');
        if (!created) {
          if (!fehler) window.toastSystem?.success('Listen-Link versendet.');
          this.form.emails = [];
          this.emailField?.setEmails([]);
          renderRecipientPlanGrouped(this.el?.querySelector('[data-sp-plan]'), null);
          return;
        }
        this.merkeErgebnis(created, { zugangsart, rechte, gueltig, gaeste: plan.guest.length, konten: plan.listLink.length });
        this.form.emails = [];
        this.plan = { ...LEERER_PLAN };
        this.zeige('ergebnis');
        this.loadShares();
      } catch (err) {
        console.error('Teilen fehlgeschlagen:', err);
        window.toastSystem?.error('Teilen fehlgeschlagen. Bitte erneut versuchen.');
      } finally {
        this._sending = false;
        if (this.ansicht === 'form') this.fussNeu();
      }
    },
  });
}
