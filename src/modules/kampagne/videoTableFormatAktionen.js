// videoTableFormatAktionen.js
// Content-Format wählen (Popover) und Anzahl gebuchter Videos ändern (Stepper).

import { oeffneMehrfachAuswahl } from '../../core/ui/mehrfachAuswahlPopover.js';
import { CONTENT_FORMATE, normalisiereContentFormat } from '../kooperation/contentFormatOptions.js';
import { anzahlErhoehen, anzahlVerringern } from '../kooperation/kooperationAnzahl.js';
import { altesFormat } from './videoTableFormatZellen.js';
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

function oeffneFormat(t, btn) {
  const video = findeVideo(t, btn.dataset.videoId)?.video;
  if (!video) return;
  const alt = altesFormat(video);
  oeffneMehrfachAuswahl({
    anker: btn,
    optionen: CONTENT_FORMATE,
    auswahl: normalisiereContentFormat(video.content_format),
    hinweis: alt ? `Bisher „${alt}“ (alte Content-Art). Ab jetzt gelten diese Formate:` : '',
    onClose: (auswahl) => void speichereFormat(t, video.id, auswahl)
  });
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

/** @returns {boolean} ob der Klick zu Content-Format oder Anzahl gehörte */
export function formatKlick(t, e) {
  const format = e.target.closest('[data-action="content-format"]');
  if (format) {
    e.preventDefault();
    oeffneFormat(t, format);
    return true;
  }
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
