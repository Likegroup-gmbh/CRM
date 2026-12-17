// rechnungenLaden.js
// Daten des Tabs „Rechnungen“: Kooperationen der Sicht (Produktion, Linie oder alle Linien),
// deren Creator-Rechnungen mit Belegen und die Creator-Kosten als Soll der Kennzahlen.

import { RECHNUNG_LIST_SELECT, hydrateRechnungPdfs } from '../rechnung/Monatsblatt.js';
import { sumKooperationCreatorKosten } from '../rechnung/creatorKostenSumme.js';
import { scopeKoopsByLinie } from '../produktion/ProduktionService.js';
import { effectiveLinie } from '../kampagne/linienScope.js';
import { batchInQuery } from '../kampagne/videoTableQueries.js';
import { pruefeRechnungenRecht, RECHNUNGEN_TAB } from './rechnungenRecht.js';

const KOOP_SELECT = 'id, einkaufspreis_netto, einkaufspreis_zusatzkosten, ksk_selbstzahler, ksk_betrag';

/** Linie, die der Tab lädt. null = ganze Produktion. */
export function linieDerSicht(detail) {
  const einzigeLinie = (detail.linien || []).length <= 1;
  return einzigeLinie ? null : effectiveLinie(detail, RECHNUNGEN_TAB);
}

async function kooperationenDerSicht(db, detail) {
  let query = db.from('kooperationen').select(KOOP_SELECT);
  if (detail.produktionId) query = query.eq('produktion_id', detail.produktionId);
  else if (detail.kampagneId) query = query.eq('kampagne_id', detail.kampagneId);
  else return [];
  query = scopeKoopsByLinie(query, linieDerSicht(detail));
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data || [];
}

async function inBloecken(db, table, select, column, ids, extra) {
  if (!ids.length) return [];
  const { data, error } = await batchInQuery(db.from(table), select, column, ids, extra);
  if (error) throw new Error(error.message);
  return data || [];
}

/**
 * @returns {Promise<{ rechnungen: Array, creatorKosten: number }>}
 */
export async function ladeRechnungen(detail, db = window.supabase) {
  pruefeRechnungenRecht();
  if (!db) return { rechnungen: [], creatorKosten: 0 };

  const koops = await kooperationenDerSicht(db, detail);
  const koopIds = koops.map(k => k.id);
  if (!koopIds.length) return { rechnungen: [], creatorKosten: 0 };

  const [videos, rechnungen] = await Promise.all([
    inBloecken(db, 'kooperation_videos', 'id, kooperation_id, einkaufspreis_netto', 'kooperation_id', koopIds),
    inBloecken(db, 'rechnung', RECHNUNG_LIST_SELECT, 'kooperation_id', koopIds,
      q => q.order('gestellt_am', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }))
  ]);
  await hydrateRechnungPdfs(rechnungen);

  return {
    rechnungen,
    creatorKosten: sumKooperationCreatorKosten(koops, videos)
  };
}
