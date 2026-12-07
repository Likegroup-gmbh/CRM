// versandAdressen.js
// Creator-Adressen zu den Versand-Zeilen der Kooperationstabelle.

import { batchInQuery } from './videoTableQueries.js';

const ADRESSE_SELECT = 'id, strasse, hausnummer, plz, stadt, land, adressname';

/** @returns {Promise<Record<string, object>>} Adresse je creator_adresse_id */
export async function ladeCreatorAdressen(versandInfos) {
  const map = {};
  const ids = [...new Set((versandInfos || []).map(v => v.creator_adresse_id).filter(Boolean))];
  if (!ids.length) return map;
  try {
    const { data } = await batchInQuery(window.supabase.from('creator_adressen'), ADRESSE_SELECT, 'id', ids);
    (data || []).forEach(a => { map[a.id] = a; });
  } catch (e) {
    console.warn('⚠️ Creator-Adressen konnten nicht geladen werden:', e);
  }
  return map;
}
