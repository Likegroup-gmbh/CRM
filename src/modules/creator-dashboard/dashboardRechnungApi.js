// dashboardRechnungApi.js
// Rechnung aus dem Dashboard über Netlify (dashboard-rechnung): PDF in den privaten Bucket legen,
// von Liky lesen lassen, einreichen. Sitzung und Kooperation reisen im Body mit.

import { netlifyAufruf } from './dashboardDateien.js';

const BUCKET = 'rechnungen';

/** @returns {Promise<{ ok, pfad?, fehler?, code? }>} */
export async function rechnungAblegen(basis, file) {
  const start = await netlifyAufruf('dashboard-rechnung', {
    ...basis, schritt: 'ablegen', fileName: file.name, fileSize: file.size,
  });
  if (!start.ok) return start;
  const { pfad, token } = start.data;
  const { error } = await window.supabase.storage.from(BUCKET)
    .uploadToSignedUrl(pfad, token, file, { contentType: 'application/pdf' });
  if (error) return { ok: false, fehler: 'Fehlgeschlagen — bitte erneut versuchen' };
  return { ok: true, pfad };
}

/** @returns {Promise<{ ok, data?: { gelesen, abgleich?, erwartet, fehler? }, fehler? }>} */
export function rechnungLesen(basis, pfad) {
  return netlifyAufruf('dashboard-rechnung', { ...basis, schritt: 'lesen', pfad });
}

/** @returns {Promise<{ ok, data?: { rechnungId, nummer, faelligAm }, fehler? }>} */
export function rechnungEinreichen(basis, { pfad, werte, fileName, rechnungId = null }) {
  return netlifyAufruf('dashboard-rechnung', { ...basis, schritt: 'einreichen', pfad, werte, fileName, rechnungId });
}
