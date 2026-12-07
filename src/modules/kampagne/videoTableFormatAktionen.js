// videoTableFormatAktionen.js
// Content-Format speichern (TableSelect mit Mehrfachauswahl) und Anzahl gebuchter Videos
// ändern (Stepper).

import { normalisiereContentFormat } from '../kooperation/contentFormatOptions.js';
import { anzahlErhoehen, anzahlVerringern } from '../kooperation/kooperationAnzahl.js';
import { CONTENT_FORMAT_FIELD } from './videoTableFormatZellen.js';
import {
  findeVideo,
  markiereEigeneAenderung,
  patchKooperation,
  patchVideo,
  videoEntfernen,
  videoHinzufuegen
} from './videoTableStorePatch.js';

async function speichereFormat(t, videoId, auswahl) {
  const werte = normalisiereContentFormat(auswahl);
  const vorher = findeVideo(t, videoId)?.video?.content_format || [];
  markiereEigeneAenderung(t, videoId);
  patchVideo(t, videoId, { content_format: werte });
  t.refilter();
  const { error } = await window.supabase.from('kooperation_videos').update({ content_format: werte }).eq('id', videoId);
  if (error) {
    console.error('Content-Format nicht gespeichert:', error);
    patchVideo(t, videoId, { content_format: vorher });
    t.refilter();
    window.toastSystem?.show('Content-Format konnte nicht gespeichert werden', 'error');
  }
}

/** @returns {boolean} ob das table-select-change-Event das Content-Format dieser Tabelle war */
export function formatAuswahl(t, container, e) {
  const { field, itemId, value, element } = e.detail || {};
  if (field !== CONTENT_FORMAT_FIELD || !container.contains(element)) return false;
  if (findeVideo(t, itemId)) void speichereFormat(t, itemId, value);
  return true;
}

async function aendereAnzahl(t, btn, richtung) {
  const koopId = btn.dataset.kooperationId;
  const koop = t.kooperationen.find(k => k.id === koopId);
  if (!koop || t._anzahlLaeuft?.has(koopId)) return;
  (t._anzahlLaeuft ||= new Set()).add(koopId);
  btn.disabled = true;
  try {
    const videos = t.videos?.[koopId] || [];
    markiereEigeneAenderung(t, koopId);
    if (richtung > 0) {
      const neu = await anzahlErhoehen(koop, videos, t.kampagneId);
      markiereEigeneAenderung(t, neu.id);
      videoHinzufuegen(t, koopId, neu);
      patchKooperation(t, koopId, { videoanzahl: (Number(koop.videoanzahl) || 0) + 1 });
    } else {
      const weg = await anzahlVerringern(koop, videos);
      videoEntfernen(t, koopId, weg);
      patchKooperation(t, koopId, { videoanzahl: Math.max(1, (Number(koop.videoanzahl) || 1) - 1) });
    }
    t.updateTabCounts?.();
    t.refilter();
  } catch (error) {
    console.error('Anzahl nicht geändert:', error);
    window.toastSystem?.show(error.message || 'Anzahl konnte nicht geändert werden', 'error');
    btn.disabled = false;
  } finally {
    t._anzahlLaeuft.delete(koopId);
  }
}

/** @returns {boolean} ob der Klick zum Anzahl-Stepper gehörte */
export function anzahlKlick(t, e) {
  const plus = e.target.closest('[data-action="anzahl-plus"]');
  if (plus) {
    e.preventDefault();
    void aendereAnzahl(t, plus, 1);
    return true;
  }
  const minus = e.target.closest('[data-action="anzahl-minus"]');
  if (minus) {
    e.preventDefault();
    void aendereAnzahl(t, minus, -1);
    return true;
  }
  return false;
}
