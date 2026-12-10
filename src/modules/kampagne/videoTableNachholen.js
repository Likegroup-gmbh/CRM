// videoTableNachholen.js
// Delta nach einer Realtime-Pause (kampagneAenderungenSeit.js) auf die Realtime-Handler der
// Videotabelle verteilen, als kämen die Events live. Die Handler prüfen Zugehörigkeit,
// eigene Writes und offene Eingaben selbst; doppelte Zeilen sind harmlos.

const alsEvent = (eventType, row) => ({ eventType, new: row, old: {} });

function zeitVon(row) {
  return Date.parse(row?.updated_at || row?.created_at || '') || 0;
}

// handleCommentChange lädt alle Kommentare des Videos nach: ein Aufruf je Video reicht.
function neuesteJeVideo(rows) {
  const je = new Map();
  for (const row of rows) {
    if (!row?.video_id) continue;
    const bisher = je.get(row.video_id);
    if (!bisher || zeitVon(row) >= zeitVon(bisher)) je.set(row.video_id, row);
  }
  return [...je.values()];
}

const DIREKT = [
  'kooperation_video_zeitkommentar',
  'kooperation_still_comment',
  'custom_column_values',
  'kooperation_medien_stand'
];

/**
 * @param {import('./VideoTableRealtimeHandler.js').VideoTableRealtimeHandler} handler
 * @param {{ kooperation_ids: string[], [tabelle: string]: object[] }} aenderungen
 */
export function nachholen(handler, aenderungen) {
  if (handler._destroyed || !aenderungen) return;
  const table = handler.table;
  const route = (tabelle, payload) => handler._onRealtimeChange(tabelle, payload);

  // Was lokal steht und serverseitig fehlt, wurde in der Pause gelöscht
  const vorhanden = new Set(aenderungen.kooperation_ids || []);
  for (const koop of [...(table.kooperationen || [])]) {
    if (!vorhanden.has(koop.id)) handler.handleKooperationDeletedById(koop.id, 'nachholen');
  }

  for (const row of aenderungen.kooperationen || []) {
    const bekannt = (table.kooperationen || []).some(k => k.id === row.id);
    route('kooperationen', alsEvent(bekannt ? 'UPDATE' : 'INSERT', row));
  }

  for (const row of aenderungen.kooperation_videos || []) {
    route('kooperation_videos', alsEvent(handler._knowsVideo(row.id) ? 'UPDATE' : 'INSERT', row));
  }

  for (const row of neuesteJeVideo(aenderungen.kooperation_video_comment || [])) {
    route('kooperation_video_comment', alsEvent('UPDATE', row));
  }

  for (const tabelle of DIREKT) {
    for (const row of aenderungen[tabelle] || []) route(tabelle, alsEvent('UPDATE', row));
  }
}
