// Zugänge als zweite Ansicht im Teilen-Dropdown: pro Zugang Tag „Mit Code“ / „Ohne Code“, Meta und ⋯.
// Link kopieren geht bei jedem Zugang mit abrufbarem Link (`link_abrufbar`): Code-Zugänge mit Klartext-Token
// kopieren lokal, Link-Zugänge holen ihn vom Server (data-sp="link-holen"). Nur ältere Link-Zugänge ohne
// gespeicherten Link haben kein Icon; dort hilft „Neuen Link erzeugen“ im ⋯.
// Mixin für SharePopover; das ⋯ ist ein ActionsDropdown-Portal an document.body.

import { escapeHtml } from '../format.js';
import { icon } from '../icons/IconSystem.js';
import { ZUGANGSART_TEXT, regelFuer } from '../../modules/share/shareKonfig.js';
import { codeBlockHtml, linkFeldHtml } from './sharePopoverErgebnis.js';

export function gastLink(token, origin) {
  return `${origin}/share/${token}`;
}

export function initialen(label) {
  const woerter = String(label || '').trim().split(/[\s._-]+/).filter((wort) => /^\p{L}/u.test(wort));
  if (!woerter.length) return '?';
  const zeichen = woerter.length > 1 ? woerter[0][0] + woerter[1][0] : woerter[0][0];
  return zeichen.toLocaleUpperCase('de-DE');
}

function datum(iso) {
  return new Date(iso).toLocaleDateString('de-DE');
}

export function zugangsMeta(share) {
  const teile = [
    share.rechte === 'feedback' ? 'Ansehen + Bearbeiten' : 'Ansehen',
    share.last_access_at ? `Zuletzt ${datum(share.last_access_at)}` : 'Noch nicht geöffnet',
    share.expires_at
      ? `Bis ${datum(share.expires_at)}`
      : (share.ends_with_kampagne ? 'Endet mit Kampagne' : 'Ohne Ablauf'),
  ];
  const namen = (share.share_participants || []).map((p) => p.name).filter(Boolean);
  if (namen.length) teile.push(namen.join(', '));
  return teile.join(' · ');
}

/** Einträge des ⋯ je Zugangsart. `rechteWaehlbar`: Bearbeiten umschaltbar (nur Code-Zugänge). */
export function menueEintraege(share, { rechteWaehlbar }) {
  const link = share.zugangsart === 'link';
  return [
    ['share-rename', 'pencil-square', 'Umbenennen'],
    ['share-mail', 'envelope', 'Per Mail senden'],
    ...(link
      ? [['share-rotate-link', 'link', 'Neuen Link erzeugen'], ['share-add-code', 'lock-closed', 'Code hinzufügen']]
      : [['share-rotate', 'refresh', 'Neuen Code erzeugen']]),
    ...(!link && rechteWaehlbar
      ? [['share-rechte', 'check-circle', share.rechte === 'feedback' ? 'Nur ansehen erlauben' : 'Bearbeiten erlauben']]
      : []),
    null,
    ['share-revoke', 'trash', 'Widerrufen', true],
  ];
}

function menueHtml(share, opts) {
  const id = escapeHtml(share.id);
  const eintraege = menueEintraege(share, opts).map((e) => (e
    ? `<a href="#" class="action-item${e[3] ? ' action-danger' : ''}" data-action="${e[0]}" data-id="${id}">${icon(e[1])}${escapeHtml(e[2])}</a>`
    : '<div class="action-separator"></div>')).join('');
  return `
    <div class="actions-dropdown-container" data-entity-type="list_share">
      <button type="button" class="actions-toggle" aria-expanded="false" aria-label="Weitere Aktionen" title="Weitere Aktionen">
        ${icon('dots-vertical-filled')}
      </button>
      <div class="actions-dropdown">${eintraege}</div>
    </div>`;
}

export function zugangHtml(share, { origin, code = '', link = '', rechteWaehlbar = false }) {
  const label = share.label || 'Zugang';
  const meta = zugangsMeta(share);
  const ohneCode = share.zugangsart === 'link';
  const kopierLink = !ohneCode && share.token ? gastLink(share.token, origin) : '';
  const linkTitel = ohneCode ? 'Link kopieren' : 'Gast-Link kopieren';
  const kopierKnopf = kopierLink
    ? `<button type="button" class="share-popover__icon-knopf" data-sp="copy" data-text="${escapeHtml(kopierLink)}"
          title="${linkTitel}" aria-label="${linkTitel}">${icon('link-kopieren')}</button>`
    : (share.link_abrufbar
      ? `<button type="button" class="share-popover__icon-knopf" data-sp="link-holen" data-share-id="${escapeHtml(share.id)}"
          title="${linkTitel}" aria-label="${linkTitel}">${icon('link-kopieren')}</button>`
      : '');
  return `
    <div class="share-popover__zugang" data-share-id="${escapeHtml(share.id)}">
      <div class="share-popover__zugang-zeile">
        <span class="share-recipient-avatar" aria-hidden="true">${escapeHtml(initialen(label))}</span>
        <div class="share-popover__zugang-text">
          <span class="share-popover__zugang-name" data-sp-name title="${escapeHtml(label)}">${escapeHtml(label)}</span>
          <span class="share-popover__zugang-meta" title="${escapeHtml(meta)}">
            <span class="share-popover__tag share-popover__tag--${ohneCode ? 'link' : 'code'}">${escapeHtml(ZUGANGSART_TEXT[share.zugangsart] || ZUGANGSART_TEXT.code)}</span>${escapeHtml(meta)}
          </span>
        </div>
        ${kopierKnopf}
        ${menueHtml(share, { rechteWaehlbar })}
      </div>
      <div class="share-popover__zugang-frisch" data-sp-frisch>${code ? codeBlockHtml(code) : ''}${link && ohneCode ? linkFeldHtml(link) : ''}</div>
      <div class="share-popover__zeilenmail" data-row-mail="${escapeHtml(share.id)}" hidden></div>
    </div>`;
}

export function installSharePopoverZugaenge(proto) {
  Object.assign(proto, {
    zugaengeHtml() {
      const n = this.shares.length;
      const origin = window.location.origin;
      const rechteWaehlbar = (regelFuer(this.ctx.entityType)?.rechte || []).length > 1;
      const voll = this.limitErreicht();
      const zusatz = voll ? this.ctx.adapter?.zusatz : null;
      let liste;
      if (this.sharesFehler) liste = '<p class="share-popover__leer">Fehler beim Laden.</p>';
      else if (!n) liste = '<p class="share-popover__leer">Noch keine Zugänge.</p>';
      else {
        liste = this.shares.map((share) => zugangHtml(share, {
          origin,
          code: this.codes[share.id],
          link: this.links[share.id],
          rechteWaehlbar,
        })).join('');
      }
      return `
        ${this.kopfHtml({
          titel: 'Zugänge',
          sub: n ? `${n} aktiv · ${this.ctx.entityName || ''}`.replace(/ · $/, '') : this.ctx.entityName,
          links: voll ? '' : `<button type="button" class="share-popover__zurueck" data-sp="zurueck" aria-label="Zurück zum Teilen">${icon('chevron-left')}</button>`,
        })}
        <div class="share-popover__zugaenge">${liste}</div>
        <p class="share-popover__hinweis share-popover__hinweis--fuss">${icon('information-circle')}<span>Wer ein Konto hat, braucht keinen Zugang: „Link für Konten“ öffnet die normale Seite.</span></p>
        <div class="share-popover__fuss">
          ${zusatz ? `<button type="button" class="share-popover__textknopf" data-sp="zusatz">${escapeHtml(zusatz.titel)}: ${escapeHtml(zusatz.label(this.ctx))}</button>` : '<span></span>'}
          ${voll ? '' : `<button type="button" class="mdc-btn mdc-btn--secondary" data-sp="weiterer">${icon('teilen')}<span>Neuer Zugang</span></button>`}
        </div>`;
    },

    bindZugaenge(signal) {
      document.addEventListener('click', (e) => {
        const item = e.target.closest('.actions-dropdown-portal .action-item[data-action^="share-"]');
        const quelle = item?.closest('.actions-dropdown-portal')?._sourceContainer;
        if (!item || !quelle || !this.el?.contains(quelle)) return;
        e.preventDefault();
        this.rowAction(item.dataset.action, item.dataset.id);
      }, { signal });
    },

    /** Frischen Code / Link einer Zeile setzen, ohne die Liste neu zu bauen (offenes Mail-Feld bleibt). */
    frischNeu(shareId) {
      const share = this.shares.find((s) => s.id === shareId);
      const slot = this.el?.querySelector(`[data-share-id="${shareId}"] [data-sp-frisch]`);
      if (!share || !slot) return;
      const code = this.codes[shareId];
      const link = this.links[shareId];
      slot.innerHTML = `${code ? codeBlockHtml(code) : ''}${link && share.zugangsart === 'link' ? linkFeldHtml(link) : ''}`;
      this.popover?.platziere();
    },
  });
}
