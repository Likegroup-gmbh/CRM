// videoTableMediaCells.js
// Idee, Skript und Medien-Zellen der Kampagnen-Video-Tabelle

import { icon } from '../../core/icons/IconSystem.js';
import { finalStills, stillsForVideoCell } from '../../core/stills/stillAssets.js';
import { STILL_FINAL_VARIANT } from '../../core/PromoteFinalAsset.js';
import { canPreviewImageAsset } from '../../core/VideoUploadUtils.js';
import { istSharePoint } from '../../core/ablage/ablageLink.js';
import { ordnerLinkHtml } from '../../core/ablage/ablageOrdnerLink.js';
import {
  renderVerknuepfungPill,
  renderVerknuepfungPillStatisch,
  renderVerknuepfenPill
} from '../../core/ui/verknuepfungPill.js';
import { escapeHtml } from './videoTableFieldCells.js';
import { escapeHtml as escAttr } from '../../core/format.js';
import { skriptFlowUrlSync } from '../skripte/skriptFlowZiel.js';
const PLAY_ICON = `${icon('play-circle')}`;
const FOLDER_ICON = `${icon('folder-open')}`;
const STORYS_ICON = `${icon('device-phone')}`;
const BILDER_ICON = `${icon('photo')}`;
const GEAR_ICON = `${icon('cog')}`;
const UPLOAD_ICON = `${icon('upload')}`;
const IDEE_ICON = `${icon('lightbulb', { className: 'w-4 h-4' })}`;
const UPLOAD_BTN = 'mdc-btn mdc-btn--secondary mdc-btn--sm video-upload-btn';
const SP_LINK_ICON = `${icon('link')}`;
const SP_TEILEN_ICON = `${icon('share-nodes')}`;
const SP_OEFFNEN_ICON = `${icon('arrow-top-right-on-square')}`;
const SP_ENTFERNEN_ICON = `${icon('x-mark')}`;

function renderIdeeInhalt(ctx, item) {
  const beschreibung = item.beschreibung || 'Konzept-Idee';
  const title = escapeHtml(beschreibung);
  const conceptHref = item.strategie_id
    ? `/konzepte/${item.strategie_id}`
    : '';
  const inner = `${IDEE_ICON}<span class="skript-link-title">${title}</span>`;

  if (!conceptHref) {
    return `<span class="thema-link-btn skript-link-open" title="${title}">${inner}</span>`;
  }

  return `<a href="${escapeHtml(conceptHref)}" class="thema-link-btn skript-link-open" title="${title}">${inner}</a>`;
}

export function renderIdeeStrategieInner(ctx, video) {
  const item = video.strategie_item;
  if (item) return renderIdeeInhalt(ctx, item);
  return `<span class="no-strategie-hint">Noch kein Thema/Konzept verknüpft</span>`;
}

export function renderSkriptCell(koop, video, table = null) {
  const canLink = window.permissionSystem?.canEditField('video', 'skript_id') ?? false;
  // Share-Gaeste duerfen nicht in den Skript-Editor durchgreifen -
  // Skripte werden nur ueber eigene Skript-Links geteilt.
  const isGast = Boolean(window.isGast?.());
  const skript = video.skript;
  const skriptId = video.skript_id || skript?.id;
  const titel = (skript?.titel || '').trim() || 'Skript';

  if (skriptId) {
    if (isGast) return renderVerknuepfungPillStatisch({ kind: 'skript', label: titel });
    const href = skriptFlowUrlSync({ produktionId: table?.produktionId, skript: { ...skript, id: skriptId } })
      || `/skripte/${skriptId}`;
    return renderVerknuepfungPill({
      kind: 'skript',
      label: titel,
      href,
      attrs: `data-action="open-skript" data-skript-id="${escapeHtml(skriptId)}"`
    });
  }

  if (canLink && !video.strategie_item) {
    return renderVerknuepfenPill({
      label: 'Skript verknüpfen',
      attrs: `data-action="link-skript" data-video-id="${video.id}" data-kooperation-id="${koop.id}"`
    });
  }
  return `<span class="no-strategie-hint">Noch kein Skript verknüpft</span>`;
}

/**
 * Von Hand hinterlegter SharePoint-Link (nur Team). Ohne Link: ein Klick übernimmt ihn aus der
 * Zwischenablage. Mit Link: Kunden-Link kopieren, in SharePoint öffnen, entfernen.
 */
export function sharePointLinkHtml(video) {
  const id = escAttr(video.id);
  if (video._spBusy) {
    return `<span class="media-pill-btn sp-link-btn is-busy" aria-busy="true" title="SharePoint-Link wird geprüft…">${SP_LINK_ICON}</span>`;
  }
  if (!video.sharepoint_link) {
    return `<button type="button" class="media-pill-btn sp-link-btn" data-action="sp-link-einfuegen" data-video-id="${id}" title="SharePoint-Link hinterlegen: Link kopieren und hier klicken (oder Zeile anklicken und einfügen)" aria-label="SharePoint-Link hinterlegen">${SP_LINK_ICON}</button>`;
  }
  return `<span class="sp-link-pill" data-video-id="${id}">`
    + `<button type="button" class="media-pill-btn sp-link-btn sp-link-btn--gesetzt" data-action="sp-link-teilen" data-video-id="${id}" title="Kunden-Link kopieren (1 Jahr, ohne Anmeldung)" aria-label="Kunden-Link kopieren">${SP_TEILEN_ICON}</button>`
    + `<a class="media-pill-btn" href="${escAttr(video.sharepoint_link)}" target="_blank" rel="noopener noreferrer" title="In SharePoint öffnen" aria-label="In SharePoint öffnen">${SP_OEFFNEN_ICON}</a>`
    + `<button type="button" class="media-pill-btn sp-link-entfernen" data-action="sp-link-entfernen" data-video-id="${id}" title="SharePoint-Link entfernen" aria-label="SharePoint-Link entfernen">${SP_ENTFERNEN_ICON}</button>`
    + '</span>';
}

export function renderContentCell(koop, video) {
  const canUpload = window.canFeature?.('mediaUpload') ?? false;
  const folderUrl = video.folder_url;
  const storyFolderUrl = video.story_folder_url;
  const videoUrl = video.file_url || video.link_content || video.asset_url;
  const hasPlayable = !!videoUrl;
  const hasStorys = !!storyFolderUrl;
  const hasContent = hasPlayable || !!folderUrl || hasStorys;

  const buttons = [];

  if (hasPlayable) {
    buttons.push(`<button type="button" class="media-pill-btn media-action-btn play-btn" data-action="play-video" data-video-id="${video.id}" data-kooperation-id="${koop.id}" title="Video abspielen">${PLAY_ICON}</button>`);
  } else if (folderUrl) {
    const ordner = ordnerLinkHtml({ url: folderUrl, kooperationId: koop.id, inhalt: FOLDER_ICON, klasse: 'media-pill-btn', titel: 'Ordner öffnen' });
    if (ordner) buttons.push(ordner);
  }

  if (hasStorys) {
    buttons.push(`<button type="button" class="media-pill-btn media-action-btn" data-action="view-storys" data-video-id="${video.id}" data-kooperation-id="${koop.id}" title="Storys ansehen">${STORYS_ICON}</button>`);
  }

  if (canUpload) buttons.push(sharePointLinkHtml(video));

  if (canUpload) {
    if (hasContent) {
      buttons.push(`<button type="button" class="media-pill-btn video-settings-btn" data-video-id="${video.id}" data-kooperation-id="${koop.id}" data-file-path="${video.currentAsset?.file_path || ''}" data-video-url="${videoUrl || ''}" title="Video verwalten">${GEAR_ICON}</button>`);
    } else {
      buttons.push(`<button type="button" class="${UPLOAD_BTN}" data-video-id="${video.id}" data-kooperation-id="${koop.id}" title="Video hochladen">${UPLOAD_ICON} Upload</button>`);
    }
  }

  if (buttons.length === 0) {
    return `<span class="no-content-placeholder">—</span>`;
  }

  return `<div class="content-cell-actions">${buttons.join('')}</div>`;
}

export function renderStillsCell(koop, video) {
  const canUpload = window.canFeature?.('mediaUpload') ?? false;
  const stills = stillsForVideoCell(koop, video);
  const hasStills = stills.length > 0
    || (!Array.isArray(koop._bilder) && !!koop.bilder_folder_url);

  const buttons = [];
  if (hasStills) {
    const countBadge = stills.length > 0 ? `<span class="filter-count-badge">${stills.length}</span>` : '';
    const stillsTitle = stills.length > 0
      ? `${stills.length} Still${stills.length !== 1 ? 's' : ''} ansehen`
      : 'Stills ansehen';
    buttons.push(`<button type="button" class="media-pill-btn media-action-btn" data-action="view-bilder" data-video-id="${video.id}" data-kooperation-id="${koop.id}" title="${stillsTitle}">${BILDER_ICON}${countBadge}</button>`);
  }

  if (canUpload) {
    if (hasStills) {
      buttons.push(`<button type="button" class="media-pill-btn video-settings-btn stills-settings-btn" data-video-id="${video.id}" data-kooperation-id="${koop.id}" data-file-path="" data-video-url="" title="Stills verwalten">${GEAR_ICON}</button>`);
    } else {
      buttons.push(`<button type="button" class="${UPLOAD_BTN} stills-upload-btn" data-video-id="${video.id}" data-kooperation-id="${koop.id}" title="Stills hochladen">${UPLOAD_ICON} Upload</button>`);
    }
  }

  if (buttons.length === 0) {
    return `<span class="no-content-placeholder">—</span>`;
  }

  return `<div class="content-cell-actions stills-cell-actions">${buttons.join('')}</div>`;
}

export function renderFinaleVersionCell(koop, video) {
  const canUpload = window.canFeature?.('mediaUpload') ?? false;
  const finals = video.finalAssets || [];
  const stillFinals = finalStills(stillsForVideoCell(koop, video));

  const buttons = finals.map(asset => {
    const label = asset.variant_name || 'Final';
    return `<button type="button" class="media-pill-btn media-action-btn finale-play-btn" data-action="play-final" data-video-id="${video.id}" data-kooperation-id="${koop.id}" data-asset-id="${asset.id}" title="Finale Version ${escapeHtml(label)} abspielen">${PLAY_ICON}<span class="finale-variant-label">${escapeHtml(label)}</span></button>`;
  });

  stillFinals.forEach(asset => {
    const label = asset.variant_name || STILL_FINAL_VARIANT;
    // Icon liegt unter dem Bild: laedt das Thumb nicht, entfernt sich das
    // <img> und das Icon bleibt stehen. SharePoint: file_url ist die webUrl
    // (Microsoft-Login), daher nur das Icon.
    const thumb = canPreviewImageAsset(asset) && !istSharePoint(asset)
      ? `<span class="finale-still-media">${BILDER_ICON}<img class="finale-still-thumb" src="${escapeHtml(asset.file_url || '')}" alt="" loading="lazy" onerror="this.remove()"></span>`
      : BILDER_ICON;
    buttons.push(`<button type="button" class="media-pill-btn media-action-btn finale-play-btn finale-still-btn" data-action="play-final-still" data-video-id="${video.id}" data-kooperation-id="${koop.id}" data-asset-id="${asset.id}" title="Finales Still ansehen">${thumb}<span class="finale-variant-label">${escapeHtml(label)}</span></button>`);
  });

  if (canUpload) {
    buttons.push(`<button type="button" class="${UPLOAD_BTN} finale-upload-btn" data-video-id="${video.id}" data-kooperation-id="${koop.id}" title="Finale Version hochladen">${UPLOAD_ICON}${finals.length === 0 && stillFinals.length === 0 ? ' Upload' : ''}</button>`);
  }

  if (buttons.length === 0) {
    return `<span class="no-content-placeholder">—</span>`;
  }

  return `<div class="content-cell-actions finale-cell-actions">${buttons.join('')}</div>`;
}
