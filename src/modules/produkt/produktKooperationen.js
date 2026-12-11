// produktKooperationen.js
// Kooperationen, die ein Produkt verwenden (kooperation_produkt), für die Spalte
// "Kooperation" der Produkt-Tabelle. Eigene Abfrage statt Embed im Listen-Select:
// fehlt die Tabelle (Migration noch nicht eingespielt), bleibt nur die Spalte leer
// und die Produktliste lädt trotzdem.

import { fetchAllRows } from '../../core/fetchAllRows.js';

const LINK_SELECT = 'id, produkt_id, kooperation:kooperation_id(id, name, briefing_id)';
// Die IDs stehen in der URL; 100 UUIDs bleiben weit unter dem Limit.
const PRODUKTE_JE_ANFRAGE = 100;

/** Kooperationen je Produkt-ID, nach Name sortiert. */
export async function ladeProduktKooperationen(sb, produktIds) {
  const ids = [...new Set((produktIds || []).filter(Boolean))];
  const map = new Map();
  if (!sb || !ids.length) return map;

  const teile = [];
  for (let i = 0; i < ids.length; i += PRODUKTE_JE_ANFRAGE) teile.push(ids.slice(i, i + PRODUKTE_JE_ANFRAGE));

  let zeilen;
  try {
    const antworten = await Promise.all(teile.map((teil) => (
      fetchAllRows(sb, 'kooperation_produkt', LINK_SELECT, 1000, (query) => query.in('produkt_id', teil))
    )));
    zeilen = antworten.flat();
  } catch (error) {
    console.warn('⚠️ Kooperationen der Produkte konnten nicht geladen werden:', error);
    return map;
  }

  for (const zeile of zeilen) {
    if (!zeile?.kooperation?.id) continue;
    if (!map.has(zeile.produkt_id)) map.set(zeile.produkt_id, []);
    map.get(zeile.produkt_id).push(zeile.kooperation);
  }
  for (const liste of map.values()) {
    liste.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'de'));
  }
  return map;
}

/** Hängt die Kooperationen als `_kooperationen` an jedes Produkt. */
export async function kooperationenAnhaengen(sb, produkte) {
  const map = await ladeProduktKooperationen(sb, (produkte || []).map((produkt) => produkt?.id));
  for (const produkt of produkte || []) {
    if (produkt) produkt._kooperationen = map.get(produkt.id) || [];
  }
  return produkte;
}
