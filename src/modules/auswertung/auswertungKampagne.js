// auswertungKampagne.js
// Kampagnenseite, Sicht „Auswertung“ (Umschalter in kampagneSicht.js): derselbe Report wie im
// Produktions-Tab auf Ebene „Gesamte Kampagne“, ohne Unterreiter. Erfasst wird pro Produktion,
// Sprünge dorthin führen in deren Tab. Team und Kunde, wie der Produktions-Tab; der Kunde liest nur.
// Nur hier lässt sich die Ampel des Ist-CPM anpassen (ADR 0099), sie gilt für die ganze Kampagne.

import { renderEmptyState } from '../../core/components/EmptyState.js';
import { selectionToSearch } from '../video-browser/videoBrowserSelection.js';
import { FINAL_ID } from '../video-browser/videoBrowserFormat.js';
import { ladeAuswertung, vergiss } from './auswertungDaten.js';
import { baueModell } from './auswertungModell.js';
import { belebeAnsicht, bindeAnsicht, ersetzeInhalt, neuerZustand, renderAnsicht } from './auswertungAnsicht.js';
import { bindeAlleAbrufen } from './auswertungAlleAbrufen.js';
import { darfErfassen, darfKostenSehen, zeigtAuswertung } from './auswertungRolle.js';
import { legeSpiegelungAn } from './auswertungPostsSpeichern.js';
import { bindeAmpel } from './auswertungAmpelBinden.js';
import { speichereAmpel } from './auswertungAmpelSpeichern.js';
import { spieleAmpel, stoppeAmpel } from './auswertungAmpelMotion.js';

/** Plus an der Zeile: Spiegelung anlegen, dann im Erfassen ihrer Produktion öffnen. */
async function spiegele(kampagneId, modell, post, plattform, knopf) {
  if (!darfErfassen()) return;
  if (knopf) knopf.disabled = true;
  try {
    const neu = await legeSpiegelungAn(post, plattform);
    vergiss(kampagneId);
    const produktionId = modell.einheitenById.get(post.einheitId)?.produktion?.id;
    if (produktionId) window.navigateTo(`/produktion/${produktionId}?tab=auswertung&ansicht=erfassen&post=${encodeURIComponent(neu.id)}`);
  } catch (error) {
    window.toastSystem?.show(`Spiegelung nicht angelegt: ${error.message}`, 'error');
    if (knopf?.isConnected) knopf.disabled = false;
  }
}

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

  let modell = baueModell(daten, { ebene: 'kampagne' });
  const zustand = neuerZustand({ ebene: 'kampagne' });
  const kontext = {
    team: zeigtAuswertung(),
    zeigeKosten: darfKostenSehen(),
    spiegeln: darfErfassen(),
    ampel: darfErfassen() && darfKostenSehen(),
    unterreiter: false
  };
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
    },
    onSpiegeln: (post, plattform, knopf) => { void spiegele(kampagneId, modell, post, plattform, knopf); },
    kampagneId
  });
  belebeAnsicht(root, modell, { posterCache: s.posterCache });

  // „Alle Videos neu abrufen“: frische Posts einsetzen, Kacheln und Tabelle neu rechnen
  const loeseAbrufen = bindeAlleAbrufen(root, {
    posts: () => modell.posts,
    nachher: (posts) => {
      vergiss(kampagneId);
      if (token !== s.token || !root.isConnected) return;
      const neu = new Map(posts.map(p => [p.id, p]));
      daten = { ...daten, posts: (daten.posts || []).map(p => neu.get(p.id) || p) };
      modell = baueModell(daten, { ebene: 'kampagne' });
      ersetzeInhalt(root, modell, zustand, kontext, { posterCache: s.posterCache });
    }
  });
  // „Ampel anpassen“: nach dem Speichern Stufen neu rechnen und den Report an Ort und Stelle umstellen
  const loeseAmpel = kontext.ampel ? bindeAmpel(root, {
    grenzen: () => modell.cpmGrenzen,
    speichere: grenzen => speichereAmpel(kampagneId, grenzen),
    nachher: (grenzen) => {
      vergiss(kampagneId);
      if (token !== s.token || !root.isConnected) return;
      daten = { ...daten, cpmGrenzen: grenzen };
      modell = baueModell(daten, { ebene: 'kampagne' });
      spieleAmpel(root, modell.cpmStufen, { eigen: modell.cpmEigen });
    }
  }) : null;
  const loeseAnsicht = s.loeseAnsicht;
  s.loeseAnsicht = () => { loeseAnsicht(); loeseAbrufen(); loeseAmpel?.(); stoppeAmpel(root); };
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
