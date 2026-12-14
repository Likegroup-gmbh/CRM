// videoTableFreigabeAktion.js
// Schalter "Finale Content-Freigabe" (ADR 0091). An: Dateien der aktuellen Feedbackschleife über
// freigeben_video_kunde als Finale Version ablegen (Team und Kundenseite, wie im Videos-Tab).
// Aus (nur Team): freigabe_aufheben_video löscht die Finalen aus dieser Schleife.

import { confirmationModal } from '../../core/ConfirmationModal.js';
import { escapeHtml as esc } from '../../core/format.js';
import { loadVideoBrowserDataFuerVideo } from '../video-browser/VideoBrowserAdapter.js';
import { freigebenVideoKunde } from '../video-browser/videoBrowserAdapterWrite.js';
import { freigabeDateien, freigabeNutzlast, freigabeSchleife, freigegebenAm } from '../video-browser/videoBrowserFreigabe.js';
import { buildTree } from '../video-browser/videoBrowserLogic.js';
import { freigabeLokal, freigabeNachziehen } from './videoTableFreigabeUi.js';
import { markiereEigeneAenderung } from './videoTableStorePatch.js';

const plural = (n, eins, mehr) => `${n} ${n === 1 ? eins : mehr}`;

// Nicht aktuelleSchleife: die verlangt "Kunde am Zug" und fällt bei vorhandenen Finalen
// oder einer Runde nur aus Kommentaren weg, obwohl der Server die Schleife freigeben würde.
async function schleifeDesVideos(videoId, team) {
  const raw = await loadVideoBrowserDataFuerVideo(videoId, { team });
  const tree = buildTree(raw, { team });
  const row = tree.kooperationen.flatMap(k => k.rows || []).find(r => r.id === videoId) || null;
  const folder = freigabeSchleife(row);
  return { row, folder, dateien: freigabeDateien(folder) };
}

async function flagSetzen(videoId) {
  const { error } = await window.supabase.from('kooperation_videos').update({ freigabe: true }).eq('id', videoId);
  if (error) throw error;
  return true;
}

async function nurMarkieren(videoId) {
  const { confirmed } = await confirmationModal.open({
    title: 'Ohne Datei freigeben?',
    message: 'In der Feedbackschleife liegt noch keine Datei. Das Content-Stück nur als freigegeben markieren?',
    confirmText: 'Markieren',
    danger: false
  });
  if (!confirmed) return false;
  return flagSetzen(videoId);
}

async function einschalten(t, videoId) {
  const team = !window.permissionSystem?.isKunde;
  const { row, folder, dateien } = await schleifeDesVideos(videoId, team);
  if (!dateien.length) {
    if (!team) throw new Error('Noch keine Fassung zum Freigeben hochgeladen.');
    return nurMarkieren(videoId);
  }
  // Finale aus dieser Schleife liegen schon vor (Flag ging verloren): nur das Flag nachziehen
  if (team && freigegebenAm(row, folder)) return flagSetzen(videoId);
  const { finals, uebersprungen } = await freigabeNutzlast(dateien);
  if (!finals.length) throw new Error('Keine Datei im Standardformat (9:16, 4:5, 1:1) gefunden.');

  const teile = [`${esc(plural(finals.length, 'Datei geht', 'Dateien gehen'))} aus ${esc(folder.name)} als Finale Version an das Team.`];
  if (uebersprungen.length) {
    teile.push(`${esc(plural(uebersprungen.length, 'Datei', 'Dateien'))} ohne Standardformat bleiben in der Feedbackschleife.`);
  }
  const { confirmed } = await confirmationModal.open({
    title: 'Finale Content-Freigabe',
    message: teile.join('<br><br>'),
    confirmText: 'Freigeben',
    danger: false
  });
  if (!confirmed) return false;
  try {
    await freigebenVideoKunde(videoId, finals);
  } catch (error) {
    if (error?.hint !== 'bereits_freigegeben') throw error;
    // Der Server rollt bei bereits_freigegeben auch das Flag zurück
    if (team) return flagSetzen(videoId);
  }
  return true;
}

async function ausschalten(videoId) {
  const { confirmed } = await confirmationModal.open({
    title: 'Freigabe zurücknehmen?',
    message: 'Die Finalen Versionen aus der aktuellen Feedbackschleife werden gelöscht. Direkt hochgeladene Finale bleiben.',
    confirmText: 'Zurücknehmen',
    danger: true
  });
  if (!confirmed) return false;
  const { error } = await window.supabase.rpc('freigabe_aufheben_video', { p_video_id: videoId });
  if (error) throw error;
  return true;
}

async function umschalten(t, input) {
  const { videoId, kooperationId } = input.dataset;
  const an = input.checked;
  input.checked = !an;
  input.disabled = true;
  try {
    markiereEigeneAenderung(t, videoId);
    const erledigt = an ? await einschalten(t, videoId) : await ausschalten(videoId);
    if (!erledigt) return;
    freigabeLokal(t, videoId, an);
    await t._drawerActions?.refreshFinalAssetsForVideo(videoId, kooperationId);
    freigabeNachziehen(t, kooperationId);
    window.toastSystem?.show(an ? 'Content freigegeben' : 'Freigabe zurückgenommen', 'success');
  } catch (error) {
    console.error('Finale Content-Freigabe fehlgeschlagen:', error);
    window.toastSystem?.show(error.message || 'Freigabe fehlgeschlagen', 'error');
  } finally {
    input.disabled = false;
  }
}

/** @returns {boolean} ob die Änderung der Freigabe-Schalter war */
export function freigabeAenderung(t, e) {
  if (e.target.dataset?.action !== 'finale-freigabe') return false;
  void umschalten(t, e.target);
  return true;
}
