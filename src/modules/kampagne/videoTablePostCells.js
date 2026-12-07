// videoTablePostCells.js
// Live Link, Views, Likes und Kommentare der Kooperationstabelle. Die Posts kommen aus
// store.livePosts (kooperation_post, ADR 0078); Zahlen pflegt die Auswertung, Links lassen sich
// hier ergänzen. Entwürfe zeigt die Zelle grau und zählt sie nicht. Ein Video mit Reel und TikTok
// zeigt beide Links und zählt beide Posts, wie die Kachel „Live-Performance“.

import { renderPlatformChip, renderStaticChip } from '../../core/components/chipCell.js';
import { formatCompactNumber, formatExactNumber } from '../../core/format/compactNumber.js';
import { escapeHtml } from '../../core/format.js';
import { renderVerknuepfenPill } from '../../core/ui/verknuepfungPill.js';
import { istBestaetigt } from './kampagneLivePerformance.js';

export const POST_ZELLE_TITEL = 'Wird in der Auswertung gepflegt';

export const POST_ZAHL_SPALTEN = {
  'col-stats-views': 'views',
  'col-stats-likes': 'likes',
  'col-stats-comments': 'comments'
};

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function postsDesVideos(store, videoId) {
  if (!videoId) return [];
  return (store?.livePosts || []).filter(p => p.video_id === videoId);
}

/** Inline-Eingabe, die der Klick auf „Link hinzufügen“ an Stelle der Pill setzt. */
export function liveLinkEingabe(videoId) {
  return `<input type="url" class="live-link-eingabe" data-action="live-link" data-video-id="${escapeHtml(videoId)}"
    placeholder="https://…" aria-label="Live-Link hinzufügen" autocomplete="off">`;
}

export function liveLinkHinzufuegenPill(videoId) {
  return renderVerknuepfenPill({
    label: 'Link hinzufügen',
    className: 'verknuepfung-pill--sekundaer',
    attrs: `data-action="live-link-oeffnen" data-video-id="${escapeHtml(videoId)}"`
  });
}

function linkNeu(videoId) {
  return `<div class="live-link-neu">${liveLinkHinzufuegenPill(videoId)}</div>`;
}

export function renderLivePostsInner(posts, koop, { videoId = null, bearbeitbar = false } = {}) {
  const fallbackHandle = koop?.creator?.instagram || koop?.creator?.tiktok || '';
  const chips = (posts || [])
    .filter(p => p.link)
    .map(p => {
      const chip = renderStaticChip({
        href: p.link,
        chip: renderPlatformChip(p.link, p.account_handle || fallbackHandle),
        title: istBestaetigt(p) ? 'Post öffnen' : 'Entwurf: Zahlen in der Auswertung prüfen'
      });
      return chip && !istBestaetigt(p) ? `<span class="video-post-entwurf">${chip}</span>` : chip;
    })
    .filter(Boolean);
  const eingabe = bearbeitbar && videoId ? linkNeu(videoId) : '';
  if (!chips.length && !eingabe) return `<span class="stacked-video-empty" title="${POST_ZELLE_TITEL}">-</span>`;
  return `<div class="video-post-links">${chips.join('')}${eingabe}</div>`;
}

/** Summe über die Posts des Videos. Ohne einen einzigen Wert bleibt es bei „—“, nie 0. */
export function summePostZahl(posts, key) {
  let summe = null;
  (posts || []).forEach((p) => {
    const wert = zahl(p.metrics?.[key]);
    if (wert != null) summe = (summe ?? 0) + wert;
  });
  return summe;
}

function letzterMesstag(posts) {
  const tage = (posts || []).map(p => p.measured_at).filter(Boolean).sort();
  return tage.length ? tage[tage.length - 1] : null;
}

export function renderPostZahlInner(alle, key) {
  const posts = (alle || []).filter(istBestaetigt);
  const summe = summePostZahl(posts, key);
  if (summe == null) return `<div class="video-stats-text" title="${POST_ZELLE_TITEL}">—</div>`;

  const teile = [formatExactNumber(summe)];
  if (posts.length > 1) teile.push(`aus ${posts.length} Posts`);
  const messtag = letzterMesstag(posts);
  if (messtag) teile.push(`Stand ${new Date(`${messtag}T00:00:00`).toLocaleDateString('de-DE')}`);
  teile.push(POST_ZELLE_TITEL);
  return `<div class="video-stats-text" title="${escapeHtml(teile.join(' · '))}">${formatCompactNumber(summe)}</div>`;
}

/** Links ergänzen darf, wer Posts anlegen darf (RLS: nur das Team). */
export function liveLinkOptionen(videoId) {
  const ps = window.permissionSystem;
  return { videoId, bearbeitbar: !!ps && !ps.isKunde && !ps.isInvestor && (ps.canEdit?.('kooperation') ?? false) };
}

/** Gerenderte Post-Zellen nachziehen, wenn die Auswertung einen Post bestätigt oder löscht. */
export function patchPostZellen(container, store) {
  if (!container) return;
  const koops = new Map((store?.kooperationen || []).map(k => [k.id, k]));
  container.querySelectorAll('td[data-col-id="col-link-live"] .video-field-wrapper[data-video-id]').forEach((el) => {
    const koop = koops.get(el.closest('tr[data-kooperation-id]')?.dataset.kooperationId);
    el.innerHTML = renderLivePostsInner(postsDesVideos(store, el.dataset.videoId), koop, liveLinkOptionen(el.dataset.videoId));
  });
  Object.entries(POST_ZAHL_SPALTEN).forEach(([colId, key]) => {
    container.querySelectorAll(`td[data-col-id="${colId}"] .video-field-wrapper[data-video-id]`).forEach((el) => {
      el.innerHTML = renderPostZahlInner(postsDesVideos(store, el.dataset.videoId), key);
    });
  });
}

/** @returns {Function|null} Abmelden vom Store */
export function bindPostZellen(table) {
  return table.store?.on?.('posts-changed', () => {
    patchPostZellen(table.containerId ? document.getElementById(table.containerId) : null, table.store);
    table._rowHeightSync?.schedule();
  }) || null;
}
