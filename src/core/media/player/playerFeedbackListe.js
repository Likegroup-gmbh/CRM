// playerFeedbackListe.js
// Datei-Kommentare (Videos-Tab und Kooperationstabelle) im Player der Tabelle.
// Runden-Notizen zeigt der Player schon als eigenes Feld; hier kommt dieselbe
// Fassung dazu, die an den anderen Stellen als Kommentar an der Datei liegt.

import { escapeHtml } from '../../format.js';
import { feedbackTargetFor } from './playerFeedbackTarget.js';
import { currentStillAsset } from './selection/still.js';
import { storyAssetFor } from './selection/story.js';

function lebt(c) {
  return !c?.deleted_at && !!String(c.text || '').trim();
}

function zeitstempel(sec) {
  if (sec === null || sec === undefined || sec === '') return '';
  const total = Math.max(0, Math.floor(Number(sec) || 0));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function ohneDatei(c) {
  return !c.asset_id && !c.story_asset_id && !c.still_asset_id;
}

/** Welche Datei der offene Player gerade kommentiert (Finale liest die Quelle). */
export function ansichtFuerKommentare(session) {
  const ft = feedbackTargetFor(session);
  const item = session?.current;
  if (!ft || !item) return null;
  const runde = ft.target.runde;
  if (item.type === 'story') {
    const asset = storyAssetFor(item.slot, session.story.version, session.story.finalAssetId);
    const assetId = asset?.is_final ? (asset.source_asset_id || null) : (asset?.id || null);
    return { videoId: ft.videoId, art: 'story', assetId, runde };
  }
  if (item.type === 'bild' || ft.kind === 'still') {
    const asset = currentStillAsset(session);
    const assetId = asset?.is_final ? (asset.source_asset_id || null) : (asset?.id || null);
    return { videoId: ft.videoId, art: 'still', assetId, runde };
  }
  const final = session.video?.version === 'final';
  const gewaehlt = (session.assets || []).find(a => a.id === session.video?.assetId);
  return {
    videoId: ft.videoId,
    art: 'video',
    assetId: final ? (gewaehlt?.source_asset_id || null) : (session.video?.assetId || null),
    runde
  };
}

function passt(c, ziel) {
  const gleicheRunde = Number(c.runde) === Number(ziel.runde);
  if (ziel.art === 'story') {
    if (ziel.assetId && c.story_asset_id === ziel.assetId) return true;
    const ohneZeit = c.timecode_sec === null || c.timecode_sec === undefined;
    return gleicheRunde && ohneDatei(c) && ohneZeit;
  }
  if (ziel.art === 'still') return !!(ziel.assetId && c.still_asset_id === ziel.assetId);
  if (ziel.assetId && c.asset_id === ziel.assetId) return true;
  return gleicheRunde && ohneDatei(c);
}

/** Datei-Kommentare der offenen Ansicht, älteste zuerst. */
export function zeitkommentareDerAnsicht(session) {
  const ziel = ansichtFuerKommentare(session);
  if (!ziel) return [];
  const liste = session.table?.zeitkommentare?.[ziel.videoId] || [];
  return liste.filter(c => lebt(c) && passt(c, ziel))
    .sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
}

export function playerKommentarListeHtml(session) {
  const innen = zeitkommentareDerAnsicht(session).map(c => {
    const label = [c.author_name || 'Unbekannt', zeitstempel(c.timecode_sec)].filter(Boolean).join(' · ');
    return `<div class="media-viewer-feedback-context">
        <span class="ctx-label">${escapeHtml(label)}</span>${escapeHtml(String(c.text).trim())}
      </div>`;
  }).join('');
  return `<div class="media-viewer-feedback-kommentare" data-player-kommentare>${innen}</div>`;
}

/** Liste im offenen Player austauschen, ohne den Player neu aufzubauen. */
export function patchPlayerKommentarListe(session) {
  const el = document.querySelector('[data-player-kommentare]');
  if (!el || !session) return;
  const neu = document.createElement('template');
  neu.innerHTML = playerKommentarListeHtml(session);
  el.replaceWith(neu.content.firstElementChild);
}
