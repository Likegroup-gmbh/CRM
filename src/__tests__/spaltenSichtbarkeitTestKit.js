// Fake-Supabase für die Spalten-Sichtbarkeit: eine Liste je (tabelle, id), RPC wie
// spalten_sichtbarkeit_patchen, dazu select/update für den Fallback ohne RPC.

import { wendePatchAn } from '../core/table/spaltenSichtbarkeit.js';

const SPALTE = {
  kampagne: 'video_table_hidden_columns',
  strategie: 'hidden_columns',
  creator_auswahl: 'hidden_columns',
  creator_list: 'hidden_columns'
};

/**
 * @param {Record<string, string[]|null>} start Startlisten, Schlüssel `${tabelle}:${id}`
 * @param {{ rpcFehlt?: boolean, rpcFehler?: object, selectFehler?: boolean }} [optionen]
 */
export function installiereSichtbarkeitsDb(start = {}, optionen = {}) {
  const db = {
    listen: { ...start },
    rpcAufrufe: [],
    updates: [],
    selects: 0,
    ...optionen
  };

  window.supabase = {
    rpc(name, params) {
      db.rpcAufrufe.push({ name, params });
      if (db.rpcFehlt) return Promise.resolve({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
      if (db.rpcFehler) return Promise.resolve({ data: null, error: db.rpcFehler });
      const key = `${params.p_tabelle}:${params.p_id}`;
      db.listen[key] = wendePatchAn(db.listen[key], { entfernen: params.p_entfernen, hinzufuegen: params.p_hinzufuegen });
      return Promise.resolve({ data: db.listen[key], error: null });
    },
    from(tabelle) {
      const q = {
        _update: null,
        _id: null,
        select() { return q; },
        update(patch) { q._update = patch; return q; },
        eq(_spalte, id) {
          q._id = id;
          if (q._update) {
            if (SPALTE[tabelle] in q._update) db.listen[`${tabelle}:${id}`] = q._update[SPALTE[tabelle]];
            db.updates.push({ tabelle, id, patch: q._update });
            return Promise.resolve({ error: null });
          }
          return q;
        },
        single() {
          db.selects += 1;
          if (db.selectFehler) return Promise.resolve({ data: null, error: { message: 'Netzwerk' } });
          return Promise.resolve({ data: { [SPALTE[tabelle]]: db.listen[`${tabelle}:${q._id}`] ?? null }, error: null });
        }
      };
      return q;
    }
  };
  return db;
}

export async function flush() {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}
