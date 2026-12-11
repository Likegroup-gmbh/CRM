// videoTableUploadFeedbackZelle.js
// Spalte "Upload & Feedback" (ADR 0090): links die aktuelle Fassung und der Upload, rechts das
// Feedback zu genau dieser Datei als offene Liste (Kopf mit Status-Tag, je Kommentar eine Zeile,
// Schnell-Kommentar unten). Hochladen geht über den Upload-Drawer (SharePoint-Ordner der
// Kooperation), der Klick auf einen Kommentar öffnet die Datei im Videos-Tab. Runden-Notizen
// aus dem Player stehen in derselben Liste (ADR 0090).

import { escapeHtml } from '../../core/format.js';
import { getVideoFeedbackSlot } from '../../core/VideoFeedbackBuckets.js';
import { icon } from '../../core/icons/IconSystem.js';
import { formatTimecode } from './videoTableZeitkommentare.js';

const KUERZEN_AB = 160;
const SICHTBARE_KOMMENTARE = 3;
const ZEITPUNKT = new Intl.DateTimeFormat('de-DE', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
});

/** Farbe des Status-Tags (status-badge aus badges-tags.css). */
const STATUS_TAG = {
  ausstehend: 'inactive',
  wartet: 'info',
  feedback: 'warning',
  freigegeben: 'success'
};

/** Fassung, an der Feedback hängt: aktuelle Datei der jüngsten Feedbackschleife. */
export function aktuelleFassung(video) {
  const asset = video?.currentAsset;
  if (!asset?.id || asset.is_final) return null;
  return { assetId: asset.id, runde: Number(asset.version_number) || 1 };
}

function kommentareDesVideos(t, videoId) {
  return [...(t.zeitkommentare?.[videoId] || [])]
    .filter(c => !c.deleted_at && String(c.text || '').trim())
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
}

/** Kommentare an der aktuellen Fassung; ohne Fassung alle des Stücks. */
export function kommentareZurFassung(liste, fassung) {
  if (!fassung) return liste;
  return liste.filter(c => c.asset_id === fassung.assetId || (!c.asset_id && Number(c.runde) === fassung.runde));
}

function notizLebt(c) {
  return !c?.deleted_at && !!String(c?.text || '').trim();
}

/** Runden-Notizen (Player, alte Spalten) der Fassung, in der Form der Datei-Kommentare. */
export function notizenZurFassung(comments, fassung) {
  if (!fassung) return [];
  const runde = Number(fassung.runde) || 1;
  return ['kunde', 'cj'].flatMap((typ) => {
    const slot = getVideoFeedbackSlot(runde, typ);
    if (!slot) return [];
    return (comments?.[slot.bucket] || []).filter(notizLebt).map(c => ({
      id: c.id,
      text: c.text,
      author_name: c.author_name,
      created_at: c.created_at,
      feedback_typ: c.feedback_typ || typ,
      runde,
      asset_id: null
    }));
  });
}

/** Datei-Kommentare und Runden-Notizen, älteste zuerst. */
export function feedbackDerFassung(zeit, notizen) {
  return [...(notizen || []), ...(zeit || [])]
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
}

export function feedbackStatus(video, fassung, kommentare) {
  if (video?.freigabe) return { key: 'freigegeben', label: 'Freigegeben' };
  if (!fassung) return { key: 'ausstehend', label: 'Noch keine Fassung' };
  const kunde = kommentare.filter(c => c.feedback_typ === 'kunde').length;
  if (kunde) return { key: 'feedback', label: `${kunde} Kunden-Feedback` };
  return { key: 'wartet', label: 'Wartet auf Feedback' };
}

/** "30.11.2026, 10:45"; ohne gültiges Datum leer. */
export function formatZeitpunkt(iso) {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? ZEITPUNKT.format(d) : '';
}

function oeffnenAttrs(video, c) {
  return `data-action="open-zeitkommentar"
      data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(video.kooperation_id || '')}"
      data-runde="${escapeHtml(c.runde)}" data-asset-id="${escapeHtml(c.asset_id || '')}"`;
}

function kommentarZeile(c, video) {
  const text = String(c.text).trim();
  const kurz = text.length > KUERZEN_AB ? `${text.slice(0, KUERZEN_AB - 1)}…` : text;
  const zeit = formatZeitpunkt(c.created_at);
  const tc = formatTimecode(c.timecode_sec);
  return `<button type="button" class="upload-feedback__eintrag" ${oeffnenAttrs(video, c)} title="${escapeHtml(text)}">
      <span class="upload-feedback__meta">
        <span class="upload-feedback__autor">${escapeHtml(c.author_name || 'Unbekannt')}</span>
        ${zeit ? `<span class="upload-feedback__zeit">${zeit}</span>` : ''}
        ${tc ? `<span class="upload-feedback__tc">${tc}</span>` : ''}
      </span>
      <span class="upload-feedback__text">${escapeHtml(kurz)}</span>
    </button>`;
}

function kannKommentieren() {
  const ps = window.permissionSystem;
  return !!ps && !ps.isInvestor && !window.isGast?.();
}

/** Linke Seite: Fassung abspielen und Upload nebeneinander. */
function dateiSeite(fassung, ids) {
  const abspielen = fassung
    ? `<button type="button" class="media-pill-btn media-action-btn upload-feedback__fassung" data-action="play-video" ${ids} title="Fassung V${fassung.runde} abspielen">${icon('play-circle')}<span>V${fassung.runde}</span></button>`
    : '';
  const upload = (window.canFeature?.('mediaUpload') ?? false)
    ? `<button type="button" class="mdc-btn mdc-btn--secondary mdc-btn--sm video-upload-btn upload-feedback__upload" ${ids} title="${fassung ? 'Neue Fassung hochladen' : 'Video hochladen'}">${icon('upload')}<span>${fassung ? 'Neue Fassung' : 'Upload'}</span></button>`
    : '';
  return `<div class="upload-feedback__dateien">${abspielen}${upload}</div>`;
}

/** Rechte Seite: Kopf mit Status-Tag, Kommentare untereinander, Eingabe als letzte Zeile. */
function feedbackSeite(video, fassung, kommentare, status, ids) {
  const titel = fassung ? `Feedback zu V${fassung.runde}` : 'Feedback';
  const kopf = `<div class="upload-feedback__kopf">
      <span class="upload-feedback__titel">${titel}</span>
      <span class="status-badge ${STATUS_TAG[status.key]} upload-feedback__status">${escapeHtml(status.label)}</span>
    </div>`;
  const sichtbar = kommentare.slice(-SICHTBARE_KOMMENTARE);
  const rest = kommentare.length - sichtbar.length;
  const mehr = rest > 0
    ? `<button type="button" class="upload-feedback__mehr" ${oeffnenAttrs(video, sichtbar[0])}>+ ${rest} ältere</button>`
    : '';
  const zeilen = sichtbar.length
    ? mehr + sichtbar.map(c => kommentarZeile(c, video)).join('')
    : `<span class="upload-feedback__leer">${fassung ? 'Noch kein Feedback' : 'Feedback nach dem ersten Upload'}</span>`;
  const eingabe = fassung && kannKommentieren()
    ? `<input type="text" class="upload-feedback__eingabe" data-action="feedback-schnell" ${ids}
        data-asset-id="${escapeHtml(fassung.assetId)}" data-runde="${fassung.runde}"
        placeholder="Feedback zu V${fassung.runde} schreiben …" aria-label="Feedback zu V${fassung.runde}" autocomplete="off">`
    : '';
  return `<div class="upload-feedback__feedback">${kopf}<div class="upload-feedback__liste">${zeilen}</div>${eingabe}</div>`;
}

export function renderUploadFeedbackZelle(ctx, video) {
  const fassung = aktuelleFassung(video);
  const zurFassung = feedbackDerFassung(
    kommentareZurFassung(kommentareDesVideos(ctx.t, video.id), fassung),
    notizenZurFassung(ctx.t.videoComments?.[video.id], fassung)
  );
  const status = feedbackStatus(video, fassung, zurFassung);
  const ids = `data-video-id="${escapeHtml(video.id)}" data-kooperation-id="${escapeHtml(ctx.koop.id)}"`;

  return `<div class="upload-feedback" data-status="${status.key}">
      ${dateiSeite(fassung, ids)}
      ${feedbackSeite(video, fassung, zurFassung, status, ids)}
    </div>`;
}

/** Nach dem Nachladen der Assets und Kommentare die gerenderten Zellen auffrischen. */
export function patchUploadFeedbackZellen(container, t) {
  if (!container || !t?.kooperationen) return;
  container.querySelectorAll('td[data-col-id="col-upload-feedback"] .video-field-wrapper[data-video-id]').forEach((el) => {
    if (el.contains(document.activeElement)) return;
    const koopId = el.closest('tr[data-kooperation-id]')?.dataset.kooperationId;
    const koop = t.kooperationen.find(k => k.id === koopId);
    const video = (t.videos?.[koopId] || []).find(v => v.id === el.dataset.videoId);
    if (koop && video) el.innerHTML = renderUploadFeedbackZelle({ t, koop }, video);
  });
}
