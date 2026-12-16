// Speichert die Spalten-Sichtbarkeit als Patch (ADR 0098). Die RPC ändert nur die
// betroffenen Einträge in einem UPDATE, gleichzeitige Änderungen anderer bleiben erhalten.
// Ohne die RPC (Migration 20270113 noch nicht eingespielt) wird frisch gelesen, der Patch
// angewendet und geschrieben.

import { wendePatchAn } from './spaltenSichtbarkeit.js';

const RPC = 'spalten_sichtbarkeit_patchen';

const SPALTE_JE_TABELLE = {
  kampagne: 'video_table_hidden_columns',
  strategie: 'hidden_columns',
  creator_auswahl: 'hidden_columns',
  creator_list: 'hidden_columns'
};

let rpcFehlt = false;
const offeneAuftraege = new Map();

function istRpcFehlt(error) {
  return error?.code === 'PGRST202' || /could not find the function/i.test(String(error?.message || ''));
}

function spalteVon(tabelle) {
  const spalte = SPALTE_JE_TABELLE[tabelle];
  if (!spalte) throw new Error(`Tabelle ${tabelle} hat keine Spalten-Sichtbarkeit`);
  return spalte;
}

/** Frischer Stand aus der Datenbank. Wirft bei Fehler, damit niemand auf einer leeren Liste weiterschreibt. */
export async function ladeSichtbarkeit(tabelle, id) {
  const spalte = spalteVon(tabelle);
  const { data, error } = await window.supabase.from(tabelle).select(spalte).eq('id', id).single();
  if (error) throw error;
  const liste = data?.[spalte];
  return Array.isArray(liste) ? liste : [];
}

/** Speichert den Patch und gibt die Liste zurück, wie sie danach in der Datenbank steht. */
export async function speichereSichtbarkeit({ tabelle, id, patch }) {
  const spalte = spalteVon(tabelle);
  if (!rpcFehlt && typeof window.supabase?.rpc === 'function') {
    const { data, error } = await window.supabase.rpc(RPC, {
      p_tabelle: tabelle,
      p_id: id,
      p_entfernen: patch.entfernen,
      p_hinzufuegen: patch.hinzufuegen
    });
    if (!error) return Array.isArray(data) ? data : [];
    if (!istRpcFehlt(error)) throw error;
    rpcFehlt = true;
  }

  const neu = wendePatchAn(await ladeSichtbarkeit(tabelle, id), patch);
  const { error } = await window.supabase.from(tabelle).update({ [spalte]: neu }).eq('id', id);
  if (error) throw error;
  return neu;
}

/**
 * Optimistisch umschalten: sofort lokal anwenden, dann den Serverstand übernehmen.
 * Übernommen wird erst, wenn kein weiterer Auftrag für denselben Datensatz offen ist.
 * Haben sich Aufträge überschnitten oder ist einer gescheitert, gilt der frisch geladene
 * Stand (sonst der vorherige). Bei Fehler kommt ein Toast.
 * @returns {Promise<string[]|null>} Serverstand oder null bei Fehler
 */
export async function toggleMitRollback({ lesen, setzen, tabelle, id, patch, fehlerText }) {
  const schluessel = `${tabelle}:${id}`;
  const lauf = offeneAuftraege.get(schluessel) || { offen: 0, neuLaden: false };
  if (lauf.offen > 0) lauf.neuLaden = true;
  lauf.offen += 1;
  offeneAuftraege.set(schluessel, lauf);
  const vorher = lesen();
  setzen(wendePatchAn(vorher, patch));

  let server = null;
  try {
    server = await speichereSichtbarkeit({ tabelle, id, patch });
  } catch (error) {
    console.error('Spalten-Sichtbarkeit speichern fehlgeschlagen:', error);
    window.toastSystem?.show(fehlerText || 'Spalte konnte nicht gespeichert werden', 'error');
    lauf.neuLaden = true;
  }

  lauf.offen -= 1;
  if (lauf.offen > 0) return server;
  offeneAuftraege.delete(schluessel);
  if (!lauf.neuLaden) {
    setzen(server);
    return server;
  }
  try {
    setzen(await ladeSichtbarkeit(tabelle, id));
  } catch {
    if (!server) setzen(vorher);
  }
  return server;
}

export function __resetSpaltenSichtbarkeitSpeichern() {
  rpcFehlt = false;
  offeneAuftraege.clear();
}
