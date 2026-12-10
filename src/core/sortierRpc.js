// Neue Reihenfolge einer Liste in einem Statement (RPC) statt N paralleler PATCHes: ein Drag & Drop
// über 40 Zeilen waren 40 Requests, 40 Transaktionen und 40 Realtime-Events, auch für Zeilen,
// deren Position gleich blieb. Die RPC schreibt nur geänderte Zeilen.
//
// Ohne die RPC (Migration noch nicht eingespielt) oder bei Fehler läuft der bisherige Weg
// Zeile für Zeile. Fehlt die Funktion, wird sie bis zum Neuladen nicht mehr versucht.

const FEHLENDE_RPCS = new Set();

function rpcFehlt(error) {
  return error?.code === 'PGRST202' || /could not find the function/i.test(String(error?.message || ''));
}

/**
 * @param {string} rpc Name der Funktion
 * @param {object} params Parameter der RPC
 * @param {() => Promise<void>} einzeln bisheriger Weg (wirft bei Fehler)
 */
export async function sortierenPerRpc(rpc, params, einzeln) {
  if (!FEHLENDE_RPCS.has(rpc) && typeof window.supabase?.rpc === 'function') {
    const { error } = await window.supabase.rpc(rpc, params);
    if (!error) return;
    if (rpcFehlt(error)) FEHLENDE_RPCS.add(rpc);
    else console.warn(`${rpc} fehlgeschlagen, sortiere einzeln:`, error);
  }
  await einzeln();
}

/** Bisheriger Weg: ein PATCH je Zeile, parallel. Wirft, wenn einer scheitert. */
export async function einzelnPatchen(tabelle, zeilen, logText) {
  const results = await Promise.all(zeilen.map(({ id, ...felder }) => (
    window.supabase.from(tabelle).update(felder).eq('id', id)
  )));
  const errors = results.filter(r => r.error);
  if (errors.length > 0) {
    console.error(logText, errors);
    throw new Error('Sortierung konnte nicht aktualisiert werden');
  }
}

export function __resetSortierRpc() {
  FEHLENDE_RPCS.clear();
}
