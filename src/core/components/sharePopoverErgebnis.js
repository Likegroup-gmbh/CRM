// Ergebnis im Teilen-Dropdown: der frische Link (Ohne Code) bzw. Link + Code (Mit Code).
// Der Code ist nur jetzt sichtbar (der Server speichert nur seinen Hash). Der Link bleibt unter Zugänge kopierbar.
// Mixin für SharePopover. Das Dropdown bleibt offen, ein Klick daneben schließt es.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';
import { renderSeitenButton } from './SeitenButton.js';
import { RECHTE_TEXT, ZUGANGSART_TEXT, regelFuer } from '../../modules/share/shareKonfig.js';
import { gueltigOptionen } from './sharePopoverForm.js';

/** Text zum Weiterleiten (Chat, Telefon-Notiz): Name, Link und Code. */
export function einladungsText({ entityName, link, code }) {
  return [entityName, `Link: ${link}`, code ? `Code: ${code}` : ''].filter(Boolean).join('\n');
}

/** 482913 → „482 913“, lesbarer zum Diktieren. */
export function codeAnzeige(code) {
  const ziffern = String(code || '').replace(/\D/g, '');
  return ziffern.length === 6 ? `${ziffern.slice(0, 3)} ${ziffern.slice(3)}` : ziffern;
}

/** Token aus einem Link-Zugang (`/l#token`), für Nachsenden in derselben Sitzung. */
export function tokenAusLink(link) {
  const text = String(link || '');
  return text.includes('/l#') ? text.split('/l#')[1] : (text.split('/share/')[1] || '');
}

export function linkFeldHtml(link, label = 'Link kopieren') {
  return `
    <div class="share-popover__linkfeld">
      <span class="share-popover__linkfeld-icon" aria-hidden="true">${icon('link-kopieren')}</span>
      <span class="share-popover__link" title="${escapeHtml(link)}">${escapeHtml(link)}</span>
      <button type="button" class="share-popover__icon-knopf" data-sp="copy" data-text="${escapeHtml(link)}"
              aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">${icon('duplizieren')}</button>
    </div>`;
}

export function codeBlockHtml(code) {
  return `
    <div class="share-popover__code">
      <span class="share-popover__code-wert">${escapeHtml(codeAnzeige(code))}</span>
      <span class="share-popover__code-hinweis">Nur jetzt sichtbar</span>
    </div>`;
}

export function installSharePopoverErgebnis(proto) {
  Object.assign(proto, {
    /** Vor dem Nachladen zählt der eben angelegte Zugang noch nicht mit. */
    ohneWeiteren() {
      const max = regelFuer(this.ctx.entityType)?.maxZugaenge;
      return Boolean(max) && this.shares.length + 1 >= max;
    },

    merkeErgebnis(created, { zugangsart, rechte, gueltig, gaeste, konten }) {
      if (created.code) this.codes[created.shareId] = created.code;
      if (created.link) this.links[created.shareId] = created.link;
      this.ergebnis = {
        zugangsart: created.zugangsart || zugangsart,
        link: created.link,
        code: created.code || null,
        rechte,
        gueltig,
        gaeste,
        konten,
        mailed: created.mailed || 0,
      };
    },

    ergebnisSub() {
      const { gaeste, konten, mailed } = this.ergebnis;
      if (!gaeste && !konten) return this.ctx.entityName;
      if (!mailed) return 'Angelegt, Mail konnte nicht gesendet werden';
      return `An ${gaeste + konten} Empfänger gesendet`;
    },

    ergebnisHinweis() {
      const { zugangsart, gaeste } = this.ergebnis;
      if (zugangsart === 'link') return 'Den Link kannst du unter Zugänge jederzeit wieder kopieren. Ein neuer Link macht den alten ungültig.';
      return gaeste
        ? 'Die Mail enthält nur den Link. Schick den Code separat, zum Beispiel per Telefon oder Chat.'
        : 'Schick Link und Code am besten getrennt. Der Code ist nur jetzt sichtbar.';
    },

    ergebnisHtml() {
      const { zugangsart, link, code, rechte, gueltig } = this.ergebnis;
      const mitCode = zugangsart === 'code';
      const gueltigText = gueltigOptionen(this.ctx.entityType).find((o) => o.value === gueltig)?.label || 'Ohne Ablauf';
      const zeile = (label, wert) => `<div class="share-popover__zeile"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(wert)}</dd></div>`;
      const hauptText = mitCode ? einladungsText({ entityName: this.ctx.entityName, link, code }) : link;
      return `
        ${this.kopfHtml({
          titel: mitCode ? 'Zugang erstellt' : 'Link erstellt',
          sub: this.ergebnisSub(),
          links: `<span class="share-popover__erfolg" aria-hidden="true">${icon('check-circle')}</span>`,
        })}
        <div class="share-popover__ergebnis">
          ${mitCode && code ? codeBlockHtml(code) : ''}
          ${linkFeldHtml(link)}
          <dl class="share-popover__zeilen">
            ${zeile('Zugang', ZUGANGSART_TEXT[zugangsart])}
            ${zeile('Rechte', RECHTE_TEXT[rechte] || RECHTE_TEXT.ansehen)}
            ${zeile('Gültig', gueltigText)}
          </dl>
          <p class="share-popover__hinweis">${icon('information-circle')}<span>${escapeHtml(this.ergebnisHinweis())}</span></p>
        </div>
        <div class="share-popover__fuss">
          ${this.ohneWeiteren() ? '<span></span>' : '<button type="button" class="share-popover__textknopf" data-sp="weiterer">Weiterer Zugang</button>'}
          ${renderSeitenButton({
            label: mitCode ? 'Link + Code kopieren' : 'Link kopieren',
            icon: mitCode ? 'duplizieren' : 'link-kopieren',
            variant: 'main',
            attrs: { 'data-sp': 'copy', 'data-text': hauptText },
          })}
        </div>`;
    },
  });
}
