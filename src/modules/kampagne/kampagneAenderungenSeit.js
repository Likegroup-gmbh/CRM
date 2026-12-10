// Delta einer Kampagne seit einem Zeitpunkt, für das Nachholen nach einer Realtime-Pause.
// Eine RPC (kampagne_aenderungen_seit) statt des kompletten Tabellen-Reloads mit rund
// 40 Requests. Die Zeilen haben dieselbe Form wie `payload.new` der Realtime-Events.

export const AENDERUNGS_TABELLEN = [
  'kooperationen',
  'kooperation_videos',
  'kooperation_video_comment',
  'kooperation_video_zeitkommentar',
  'kooperation_still_comment',
  'custom_column_values',
  'kooperation_medien_stand'
];

/**
 * @returns {Promise<{ kooperation_ids: string[], [tabelle: string]: object[] }>}
 * Wirft bei Fehler; der Aufrufer fällt dann auf den kompletten Reload zurück.
 */
export async function ladeKampagneAenderungen(kampagneId, seitMs) {
  const { data, error } = await window.supabase.rpc('kampagne_aenderungen_seit', {
    p_kampagne_id: kampagneId,
    p_seit: new Date(seitMs).toISOString()
  });
  if (error) throw error;
  if (!data || !Array.isArray(data.kooperation_ids)) throw new Error('kampagne_aenderungen_seit: leere Antwort');

  const aenderungen = { kooperation_ids: data.kooperation_ids };
  for (const tabelle of AENDERUNGS_TABELLEN) {
    aenderungen[tabelle] = Array.isArray(data[tabelle]) ? data[tabelle] : [];
  }
  return aenderungen;
}
