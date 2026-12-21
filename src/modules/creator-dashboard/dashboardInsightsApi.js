// dashboardInsightsApi.js
// Insights aus dem Dashboard über Netlify (dashboard-insights): Screenshot verkleinern und in den
// privaten Bucket legen, Link und Screenshots speichern, Zahlen zum Link abrufen. Sitzung und
// Kooperation reisen im Body mit.

import { netlifyAufruf } from './dashboardDateien.js';
import { verkleinere } from '../auswertung/auswertungBildVerkleinern.js';

const BUCKET = 'post-screenshots';
// TikTok läuft über Apify und kann dauern; danach bleibt der Post Eingereicht und das Team ruft ab
const ABRUF_RUNDEN = 12;

/** @returns {Promise<{ ok, pfad?, groesse?, fehler?, code? }>} */
export async function screenshotAblegen(basis, { videoId, postId, file }) {
  let bild;
  try {
    bild = await verkleinere(file);
  } catch (err) {
    return { ok: false, fehler: err.message };
  }
  const start = await netlifyAufruf('dashboard-insights', {
    ...basis, schritt: 'ablegen', videoId, postId, fileName: file.name, fileSize: bild.size, contentType: bild.type,
  });
  if (!start.ok) return start;
  const { pfad, token } = start.data;
  const { error } = await window.supabase.storage.from(BUCKET).uploadToSignedUrl(pfad, token, bild, { contentType: bild.type });
  if (error) return { ok: false, fehler: 'Fehlgeschlagen — bitte erneut versuchen' };
  return { ok: true, pfad, groesse: bild.size };
}

/**
 * Speichern, mit neuem Link danach abrufen, bis der Abruf fertig ist.
 * @returns {Promise<{ ok, data?: { abgerufen: boolean|null }, fehler?, code? }>}
 */
export async function insightsSpeichern(basis, { videoId, postId, link, pfade }) {
  const gespeichert = await netlifyAufruf('dashboard-insights', { ...basis, schritt: 'speichern', videoId, postId, link, pfade });
  if (!gespeichert.ok || !gespeichert.data?.abrufen) return gespeichert.ok ? { ok: true, data: { abgerufen: null } } : gespeichert;

  let runId = null;
  for (let runde = 0; runde < ABRUF_RUNDEN; runde += 1) {
    const antwort = await netlifyAufruf('dashboard-insights', { ...basis, schritt: 'abrufen', postId: gespeichert.data.postId, runId });
    if (!antwort.ok) return { ok: true, data: { abgerufen: false } };
    if (antwort.data.fertig) return { ok: true, data: { abgerufen: antwort.data.bestaetigt === true } };
    runId = antwort.data.runId;
  }
  return { ok: true, data: { abgerufen: false } };
}
