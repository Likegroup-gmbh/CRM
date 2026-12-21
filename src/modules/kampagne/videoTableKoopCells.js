// videoTableKoopCells.js
// Creator, Status, Adresse und Aktionen der Kampagnen-Video-Tabelle

import { getCachedCreatorUploadStatus } from './CreatorUploadActions.js';
import { dashboardMenuItem } from '../creator-dashboard/crm/dashboardFreigaben.js';
import { icon } from '../../core/icons/IconSystem.js';
import { escapeHtml } from './videoTableFieldCells.js';
import { darfRezensionSchreiben } from '../creator/rezension.js';
import { renderTableAvatar, renderTableIdentity } from '../../core/format/tableIdentity.js';
import { renderVerknuepfungPill } from '../../core/ui/verknuepfungPill.js';
import { renderTableSelect } from '../../core/components/TableSelect.js';
import { istPlatzhalter } from '../kooperation/platzhalter.js';
const INSTAGRAM_ICON = `${icon('instagram')}`;
const TIKTOK_ICON = `${icon('tiktok')}`;

// Auch vom VideoTableEventBinder genutzt (Copy-Feedback)
export const COPY_ICON = `${icon('squares-2x2')}`;
export const CHECK_ICON = `${icon('check')}`;

function darfKooperationOeffnen() {
  const seite = window.canViewPage?.('kooperation');
  const recht = window.currentUser?.permissions?.kooperation?.can_view;
  return seite !== false && recht !== false;
}

/** Name der Kooperation. Kein Eingabefeld: der Name wird woanders gepflegt. */
export function renderKoopNameInner(koop) {
  const text = escapeHtml(String(koop?.name || '').trim() || '—');
  if (!koop?.id || !darfKooperationOeffnen()) return text;
  const href = `/kooperation/${encodeURIComponent(koop.id)}`;
  return `<a href="${href}" class="table-link" onclick="event.preventDefault(); window.navigateTo('${href}')">${text}</a>`;
}

export function renderCreatorInner(ctx) {
  if (istPlatzhalter(ctx.koop)) {
    const canEdit = window.permissionSystem?.canEdit('kooperation') ?? false;
    const hinweis = !ctx.t.isKundeRole() && ctx.hinweis
      ? `<div class="platzhalter-hinweis">${escapeHtml(ctx.hinweis)}</div>`
      : '';
    const action = canEdit
      ? `<button type="button" class="mdc-btn mdc-btn--secondary platzhalter-setzen" data-action="platzhalter-creator" data-id="${ctx.koop.id}">Creator setzen</button>`
      : '';
    return `<div class="koop-creator-cell"><div class="koop-creator-text"><span>Platzhalter</span>${action}${hinweis}</div></div>`;
  }
  const creator = ctx.creator;
  const rawName = `${creator.vorname || ''} ${creator.nachname || ''}`.trim() || 'Unbekannt';
  const name = escapeHtml(rawName);
  const href = `/creator/${creator.id}`;
  const nameHtml = ctx.canViewCreator && creator.id
    ? renderVerknuepfungPill({
      kind: 'creator',
      label: rawName,
      href,
      attrs: `onclick="event.preventDefault(); window.navigateTo('${href}')"`
    })
    : name;
  const socials = (creator.instagram || creator.tiktok) ? `<div class="creator-social-links">
      ${creator.instagram ? `<a href="${creator.instagram.startsWith('http') ? escapeHtml(creator.instagram) : `https://instagram.com/${encodeURIComponent(creator.instagram.replace('@', ''))}`}" target="_blank" rel="noopener" title="@${escapeHtml(creator.instagram)}">${INSTAGRAM_ICON}</a>` : ''}
      ${creator.tiktok ? `<a href="${creator.tiktok.startsWith('http') ? escapeHtml(creator.tiktok) : `https://tiktok.com/@${encodeURIComponent(creator.tiktok.replace('@', ''))}`}" target="_blank" rel="noopener" title="@${escapeHtml(creator.tiktok)}">${TIKTOK_ICON}</a>` : ''}
    </div>` : '';
  return renderTableIdentity({
    avatarHtml: creator.id
      ? renderTableAvatar({ url: creator.profilbild_thumb_url || creator.profilbild_url, name: creator.vorname || rawName })
      : '',
    nameHtml: `<div class="creator-name-row">${nameHtml}${socials}</div>`
  });
}

export function renderTagsInner(koop) {
  return (koop._tags || []).length > 0
    ? `<div class="tags tags-compact">${koop._tags.map(name => `<span class="tag tag--branche">${escapeHtml(name)}</span>`).join('')}</div>`
    : '<span class="text-muted">-</span>';
}

export function renderProduktInner(_ctx, video) {
  const produkt = video?.strategie_item?.produkt;
  if (!produkt?.id) return '<span class="strategie-cell-muted">–</span>';
  const href = `/produkt/${produkt.id}`;
  return renderVerknuepfungPill({
    kind: 'produkt',
    labelHtml: escapeHtml((produkt.name || '').trim() || 'Unbekannt'),
    href,
    attrs: `onclick="event.preventDefault(); window.navigateTo('${href}')"`
  });
}

export function renderLieferadresseInner(ctx, video) {
  const koop = ctx.koop;
  const versandForVideo = ctx.t.getVersandForVideo(video.id);
  let strasse = '';
  let plzStadt = '';
  let land = '';

  if (versandForVideo?.creator_adresse_id) {
    const ca = (ctx.t.store || ctx.t).creatorAdressen?.[versandForVideo.creator_adresse_id];
    if (ca) {
      strasse = [ca.strasse, ca.hausnummer].filter(Boolean).join(' ');
      plzStadt = [ca.plz, ca.stadt].filter(Boolean).join(' ');
      land = ca.land || '';
    }
  } else if (versandForVideo?.strasse) {
    strasse = [versandForVideo.strasse, versandForVideo.hausnummer].filter(Boolean).join(' ');
    plzStadt = [versandForVideo.plz, versandForVideo.stadt].filter(Boolean).join(' ');
    land = versandForVideo.land || '';
  }

  if (!strasse && !plzStadt && koop.creator) {
    strasse = [koop.creator.lieferadresse_strasse, koop.creator.lieferadresse_hausnummer]
      .filter(Boolean).join(' ');
    plzStadt = [koop.creator.lieferadresse_plz, koop.creator.lieferadresse_stadt]
      .filter(Boolean).join(' ');
    land = koop.creator.lieferadresse_land || '';
  }

  const lines = [strasse, plzStadt].filter(Boolean);
  const copyText = [strasse, plzStadt, land].filter(Boolean).join('\n');
  if (lines.length === 0) lines.push('-');
  const addressHtml = `<div class="small-text address-text">`
       + lines.map(l => `<div class="address-line">${escapeHtml(l)}</div>`).join('')
       + (land ? `<div class="address-line address-land-text">${escapeHtml(land)}</div>` : '')
       + `</div>`;
  const copyBtn = copyText
    ? `<button type="button" class="address-copy-btn" data-action="copy-address" data-address="${escapeHtml(copyText)}" title="Adresse kopieren">${COPY_ICON}</button>`
    : '';
  return `<div class="address-cell">${addressHtml}${copyBtn}</div>`;
}

export function renderActionsInner(ctx) {
  const koop = ctx.koop;
  const canEdit = window.permissionSystem?.canEdit('kooperation') ?? false;
  const canDelete = ctx.t.canDeleteKooperation();
  if (!canEdit && !canDelete) return '';
  return `
      <div class="actions-dropdown-container" data-entity-type="kooperation">
        <button class="actions-toggle" aria-expanded="false" aria-label="Aktionen">
          ${icon('dots-grid', { className: 'w-5 h-5' })}
        </button>
        <div class="actions-dropdown">
          ${canEdit ? renderActionStatusSubmenu(ctx.t, koop) : ''}
          ${canEdit ? `
          <a href="#" class="action-item" data-action="edit" data-id="${koop.id}">
            ${icon('pencil-square', { className: 'w-4 h-4' })}
            Bearbeiten
          </a>
          <a href="#" class="action-item" data-action="linie-verschieben" data-id="${koop.id}">
            ${icon('arrows-right-left', { className: 'w-4 h-4' })}
            In andere Linie verschieben
          </a>
          ` : ''}
          ${canEdit && koop.creator_id ? `
          <a href="#" class="action-item" data-action="vertrag-verknuepfen" data-id="${koop.id}">
            ${icon('link', { className: 'w-4 h-4' })}
            Bestehenden Vertrag verknüpfen
          </a>
          ` : ''}
          ${darfRezensionSchreiben() && koop.creator_id ? `
          <a href="#" class="action-item" data-action="rezension" data-id="${koop.id}" data-creator-id="${koop.creator_id}">
            ${icon('star', { className: 'w-4 h-4' })}
            Rezension abgeben
          </a>
          ` : ''}
          ${canEdit ? renderCreatorUploadItems(ctx.t, koop) : ''}
          ${canEdit && koop.creator_id && window.isInternal?.() ? `
            <div class="action-separator"></div>
            ${dashboardMenuItem(ctx.t.kampagneId, koop.id)}
          ` : ''}
          ${canDelete ? `
            <div class="action-separator"></div>
            <a href="#" class="action-item action-danger" data-action="delete" data-id="${koop.id}">
              ${icon('trash-alt', { className: 'w-4 h-4' })}
              Löschen
            </a>
          ` : ''}
        </div>
      </div>
    `;
}

function renderCreatorUploadItems(table, koop) {
  if (!(window.canFeature?.('mediaUpload') ?? false)) return '';
  if (!koop.creator_id) return '';

  const status = getCachedCreatorUploadStatus(table.kampagneId).get(koop.creator_id);
  const stateLine = status?.expiresAt
    ? `<div class="action-item action-item--info" style="pointer-events:none; font-size:12px; opacity:0.75;">Zugang aktiv bis ${new Date(status.expiresAt).toLocaleDateString('de-DE')}</div>`
    : '';

  const attrs = `data-id="${koop.id}" data-kampagne-id="${table.kampagneId}" data-creator-id="${koop.creator_id}"`;
  return `
      <div class="action-separator"></div>
      ${stateLine}
      <a href="#" class="action-item" data-action="creator-upload-send" ${attrs}>
        ${icon('envelope', { className: 'w-4 h-4' })}
        Upload-Link senden
      </a>
      <a href="#" class="action-item" data-action="creator-upload-resend" ${attrs}>
        ${icon('arrow-path', { className: 'w-4 h-4' })}
        Upload-Link erneut senden
      </a>
      <a href="#" class="action-item" data-action="creator-upload-copy" ${attrs}>
        ${icon('link', { className: 'w-4 h-4' })}
        Upload-Link kopieren
      </a>
      <a href="#" class="action-item action-danger" data-action="creator-upload-revoke" ${attrs}>
        ${icon('x-circle', { className: 'w-4 h-4' })}
        Upload-Zugang widerrufen
      </a>
    `;
}

function renderActionStatusSubmenu(table, koop) {
  if (!(window.permissionSystem?.canEditField('kooperation', 'status_id') ?? false)) return '';
  const statusOptions = table.statusOptions || [];
  if (statusOptions.length === 0) return '';

  const checkSvg = `${icon('check-bold', { className: 'size-5' })}`;
  const items = statusOptions.map(opt => {
    const isActive = koop.status_id === opt.id;
    return `<a href="#" class="submenu-item" data-action="set-field" data-field="status_id" data-value="${opt.id}" data-status-name="${escapeHtml(opt.name)}" data-id="${koop.id}"><span>${escapeHtml(opt.name)}</span>${isActive ? `<span class="submenu-check">${checkSvg}</span>` : ''}</a>`;
  }).join('');

  return `
      <div class="action-submenu">
        <a href="#" class="action-item has-submenu" data-submenu="status">
          ${icon('tag', { className: 'w-4 h-4' })}
          Status ändern
        </a>
        <div class="submenu" data-submenu="status" data-entity-id="${koop.id}" data-entity-type="kooperation">
          ${items}
        </div>
      </div>
    `;
}

// Feldname im 'table-select-change'-Event (VideoTableEventBinder)
export const KOOP_STATUS_FIELD = 'koop_status';

/**
 * Status-Spalte als TableSelect (wie Prio/Funnel in der Strategie-Tabelle).
 * Ohne Edit-Recht oder ohne Optionsliste (z. B. Kunde) bleibt der Trigger
 * stehen, ist aber nicht klickbar.
 */
export function renderStatusSelect(table, koop) {
  const statusOptions = table.statusOptions || [];
  const isEditable = (window.permissionSystem?.canEditField('kooperation', 'status_id') ?? false)
    && statusOptions.length > 0;
  const statusName = koop.status_name || koop.status_ref?.name || '';

  // Ohne Status null: matcht keine Option und zeigt den Platzhalter
  return renderTableSelect({
    field: KOOP_STATUS_FIELD,
    itemId: koop.id,
    value: koop.status_id || null,
    options: [
      { value: '', label: '– kein Status –' },
      ...statusOptions.map(opt => ({ value: opt.id, label: opt.name }))
    ],
    placeholder: statusName || '–',
    disabled: !isEditable
  });
}
