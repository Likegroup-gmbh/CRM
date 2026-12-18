// rechnungsAmpelLaden.js
// Laedt Kampagnen, Kooperationen, Videos und Rechnungen fuer die sichtbaren
// Auftraege und bewertet sie. Fehler liefern eine leere Map, die Tabelle
// zeigt dann einen Strich statt die ganze Liste zu blockieren.

import { fetchAllRows } from '../../core/fetchAllRows.js';
import { rechnungsAmpelNachAuftrag } from '../../core/budget/rechnungsAmpel.js';

const ID_STUECK = 100;

async function ladeInStuecken(table, select, spalte, ids) {
  if (!ids.length) return [];
  const stuecke = [];
  for (let i = 0; i < ids.length; i += ID_STUECK) stuecke.push(ids.slice(i, i + ID_STUECK));
  const seiten = await Promise.all(stuecke.map((stueck) => (
    fetchAllRows(window.supabase, table, select, 1000, (query) => query.in(spalte, stueck))
  )));
  return seiten.flat();
}

export async function ladeRechnungsAmpeln(auftragIds) {
  const ids = [...new Set((auftragIds || []).filter(Boolean))];
  if (!ids.length || !window.supabase) return new Map();

  try {
    const kampagnen = await ladeInStuecken('kampagne', 'id, auftrag_id', 'auftrag_id', ids);
    const kampagneIds = kampagnen.map((kampagne) => kampagne.id).filter(Boolean);
    const kooperationen = await ladeInStuecken(
      'kooperationen',
      'id, kampagne_id, einkaufspreis_netto',
      'kampagne_id',
      kampagneIds
    );
    const koopIds = kooperationen.map((koop) => koop.id).filter(Boolean);
    const [videos, rechnungen] = await Promise.all([
      ladeInStuecken('kooperation_videos', 'kooperation_id, einkaufspreis_netto', 'kooperation_id', koopIds),
      ladeInStuecken(
        'rechnung',
        'kooperation_id, status, nettobetrag, nettobetrag_steuerfrei, ist_schlussrechnung, created_at',
        'kooperation_id',
        koopIds
      ),
    ]);

    return rechnungsAmpelNachAuftrag({
      auftragIds: ids,
      kampagnen,
      kooperationen,
      videos,
      rechnungen,
    });
  } catch (error) {
    console.warn('Rechnungsampel konnte nicht geladen werden:', error);
    return new Map();
  }
}
