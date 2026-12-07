// auswertungKampagne.js
// Kampagnenseite, Sicht „Auswertung“ (Umschalter in kampagneSicht.js): derselbe Report wie im
// Produktions-Tab auf Ebene „Gesamte Kampagne“, ohne Unterreiter. Erfasst wird pro Produktion,
// Sprünge dorthin führen in deren Tab. Nur fürs Team, wie der Produktions-Tab.

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { selectionToSearch } from '../video-browser/videoBrowserSelection.js';
import { FINAL_ID } from '../video-browser/videoBrowserFormat.js';
import { ladeAuswertung } from './auswertungDaten.js';
import { baueModell } from './auswertungModell.js';
import { belebeAnsicht, bindeAnsicht, neuerZustand, renderAnsicht } from './auswertungAnsicht.js';
import { darfKostenSehen } from './auswertungPane.js';

function produktionFuerErfassen(modell, { postId, einheitId } = {}) {
  const post = postId ? modell.posts.find(p => p.id === postId) : null;
  const einheit = modell.einheitenById.get(post?.einheitId || einheitId)
    || modell.fehlend[0]
    || modell.einheitenById.get(modell.pruefen[0]?.einheitId);
  return einheit?.produktion?.id || null;
}

async function zeigeReport(kampagneId, s, pane) {
  pane.innerHTML = '<div class="table-loading-container"><div class="table-loading-spinner"></div></div>';
  const token = ++s.token;
  let daten;
  try {
    daten = await ladeAuswertung({ kampagneId, ebene: 'kampagne' });
  } catch (error) {
    console.error('Auswertung der Kampagne nicht geladen', error);
    if (token === s.token && pane.isConnected) {
      pane.innerHTML = renderEmptyState({ icon: 'info', title: 'Fehler beim Laden', text: 'Die Auswertung konnte nicht geladen werden.' });
    }
    return;
  }
  if (token !== s.token || !pane.isConnected) return;

  const modell = baueModell(daten, { ebene: 'kampagne' });
  const zustand = neuerZustand({ ebene: 'kampagne' });
  const kontext = { team: true, zeigeKosten: darfKostenSehen(), unterreiter: false };
  pane.innerHTML = renderAnsicht(modell, zustand, kontext);
  const root = pane.querySelector('[data-auswertung]');
  s.loeseAnsicht = bindeAnsicht(root, {
    modell: () => modell,
    zustand,
    kontext,
    posterCache: s.posterCache,
    onAnsicht: (ansicht, ziel) => {
      const produktionId = ansicht === 'erfassen' ? produktionFuerErfassen(modell, ziel) : null;
      if (produktionId) window.navigateTo(`/produktion/${produktionId}?tab=auswertung&ansicht=erfassen`);
    },
    onVideoTab: (einheit, post) => {
      const sel = { kooperationId: einheit.kooperationId, videoId: einheit.videoId, folderId: FINAL_ID, itemId: post.dateiId };
      window.navigateTo(`/produktion/${einheit.produktion.id}${selectionToSearch('?tab=videos', sel)}`);
    }
  });
  belebeAnsicht(root, modell, { posterCache: s.posterCache });
  s.geladen = true;
}

/**
 * Report der Kampagne in `pane`, geladen beim ersten Einblenden.
 * @returns {{ show: () => void, hide: () => void, destroy: () => void }}
 */
export function createKampagnenAuswertung(pane, { kampagneId }) {
  const s = { token: 0, geladen: false, posterCache: new Map(), loeseAnsicht: null };
  return {
    show() { if (!s.geladen) void zeigeReport(kampagneId, s, pane); },
    hide() {},
    destroy() { s.token += 1; s.loeseAnsicht?.(); }
  };
}
