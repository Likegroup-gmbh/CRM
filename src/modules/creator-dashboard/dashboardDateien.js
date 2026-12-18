// dashboardDateien.js
// Dateien im Creator-Dashboard: Download-Links und Uploads laufen über Netlify (dashboard-datei,
// dashboard-upload), weil nur dort SharePoint erreichbar ist. Die Sitzung reist im Body mit;
// geprüft wird sie von der Edge Function. Hochgeladen wird in Stücken direkt nach SharePoint.

import { uploadToSession } from '../../core/AblageUploader.js';

const STANDARD_FEHLER = 'Die Verbindung ist fehlgeschlagen. Bitte versuche es erneut.';

/** @returns {Promise<{ ok: boolean, data?: object, fehler?: string, code?: string, status?: number }>} */
export async function netlifyAufruf(name, body, { fetchImpl = (...a) => fetch(...a) } = {}) {
  try {
    const resp = await fetchImpl(`/.netlify/functions/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await resp.json().catch(() => ({}));
    if (resp.ok) return { ok: true, data };
    return { ok: false, fehler: data?.error || STANDARD_FEHLER, code: data?.code || null, status: resp.status };
  } catch {
    return { ok: false, fehler: STANDARD_FEHLER, code: null, status: 0 };
  }
}

/**
 * Öffnet eine Datei in einem neuen Tab. Das Fenster öffnet sofort (Popup-Blocker),
 * die Adresse kommt nach. PDFs aus SharePoint kommen als Download.
 * @param {{ token, sitzung, kooperationId }} basis
 */
export async function dateiOeffnen(basis, datei) {
  const fenster = window.open('', '_blank');
  if (fenster) fenster.opener = null;
  const antwort = await netlifyAufruf('dashboard-datei', { ...basis, datei });
  if (!antwort.ok || !antwort.data?.url) {
    fenster?.close();
    return antwort.ok ? { ok: false, fehler: 'Die Datei ist gerade nicht verfügbar.' } : antwort;
  }
  if (fenster) fenster.location = antwort.data.url;
  else window.location.assign(antwort.data.url);
  return { ok: true };
}

/**
 * start → Stücke nach SharePoint → fertig. Scheitert ein Schritt nach dem Start, wird verworfen.
 * @param {{ token, sitzung, kooperationId }} basis
 * @param {{ ziel: string, file: File, extra?: object, onProgress?: Function, signal?: AbortSignal }} opts
 * @returns {Promise<{ ok: boolean, data?: object, fehler?: string, code?: string, abgebrochen?: boolean }>}
 */
export async function dateiHochladen(basis, { ziel, file, extra = {}, onProgress, signal, uploadImpl = uploadToSession }) {
  const start = await netlifyAufruf('dashboard-upload', {
    ...basis, ...extra, schritt: 'start', ziel, fileName: file.name, fileSize: file.size
  });
  if (!start.ok) return start;
  const { upload_id: uploadId, upload_url: uploadUrl, chunk_bytes: chunkBytes } = start.data;

  let item;
  try {
    item = await uploadImpl({ file, uploadUrl, chunkBytes, signal, onProgress });
  } catch (err) {
    await netlifyAufruf('dashboard-upload', { ...basis, schritt: 'verwerfen', uploadId });
    const abgebrochen = err?.name === 'AbortError';
    return { ok: false, abgebrochen, fehler: abgebrochen ? 'Upload abgebrochen' : 'Fehlgeschlagen — bitte erneut versuchen' };
  }
  return netlifyAufruf('dashboard-upload', { ...basis, schritt: 'fertig', uploadId, itemId: item?.id || null });
}
