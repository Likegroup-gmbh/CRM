// _shared/dashboard/zugriff.js
// Creator-Dashboard (ADR 0105): Upload und Download laufen hier, weil nur Netlify an SharePoint kommt.
// Die Sitzung prueft weiter allein die Edge Function `creator-dashboard` (action zugriff); sie
// antwortet mit der geprueften Kooperation und dem Vertrag. Hier wird nichts davon selbst entschieden.

const { AblageFehler } = require('../ablage/http');

function edgeUrl(env = process.env) {
  const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  return base ? `${base}/functions/v1/creator-dashboard` : '';
}

function fehlerCode(data) {
  if (data?.sitzungAbgelaufen) return 'sitzung_abgelaufen';
  if (data?.widerrufen) return 'widerrufen';
  if (data?.ungueltig) return 'ungueltig';
  if (data?.nichtSichtbar) return 'nicht_sichtbar';
  return 'kein_zugriff';
}

/**
 * @param {{ token, sitzung, kooperationId }} body
 * @param {{ aktion?: 'zugriff'|'rechnungKontext' }} opts rechnungKontext: Sperre, Abgleichswerte, IDs der Rechnung
 * @returns {Promise<{ kooperationId, creatorId, kampagneId, zugangId, name, creatorName, lieferart, rohmaterial,
 *                    vertrag: { id, zustand } | null }>}
 */
async function dashboardZugriff(body, { fetchImpl = (...a) => fetch(...a), env = process.env, aktion = 'zugriff' } = {}) {
  const url = edgeUrl(env);
  const anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';
  if (!url || !anon) throw new AblageFehler(500, 'Serverkonfiguration unvollständig');
  const resp = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: anon, Authorization: `Bearer ${anon}` },
    body: JSON.stringify({
      action: aktion,
      token: String(body?.token ?? ''),
      sitzung: String(body?.sitzung ?? ''),
      kooperationId: String(body?.kooperationId ?? ''),
    }),
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const status = [401, 403, 404].includes(resp.status) ? resp.status : 502;
    throw new AblageFehler(status, data?.error || 'Kein Zugriff auf diese Kooperation', fehlerCode(data));
  }
  return data;
}

module.exports = { dashboardZugriff, edgeUrl };
