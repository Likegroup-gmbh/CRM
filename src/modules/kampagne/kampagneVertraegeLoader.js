// Verträge einer Produktion für den Tab „Verträge“.
// Ein Vertrag gehört hierher, wenn seine produktion_id stimmt oder er eine
// Kooperation dieser Produktion deckt (Erzeuger-Spalte oder Junction, ADR 0047).
// Alte Verträge haben oft keine produktion_id, hängen aber an der Kooperation.

import { scopeByProduktion, scopeKoopsByLinie } from '../produktion/ProduktionService.js';
import { effectiveLinie } from './linienScope.js';
import { batchInQuery } from './videoTableQueries.js';
import { vertragEkSichtbar, vertragstabErlaubt } from './vertragTabZugriff.js';

const VERTRAG_SELECT = `
  id, name, typ, is_draft, status, gesendet_am,
  datei_url, datei_path,
  unterschriebener_vertrag_url, unterschriebener_vertrag_path,
  dropbox_file_url, dropbox_file_path,
  kooperation_id, created_at,
  content_erstellung_art, anzahl_reels, anzahl_feed_posts, anzahl_storys, anzahl_videos, anzahl_fotos,
  kunde_unternehmen_id, kampagne_id, creator_id, contracting_auftrag_id,
  kunde:kunde_unternehmen_id (id, firmenname),
  kampagne:kampagne_id (id, kampagnenname, eigener_name, marke:marke_id (id, markenname)),
  kooperation:kooperation_id (id, name),
  creator:creator_id (id, vorname, nachname, mail),
  contracting_auftrag:contracting_auftrag_id (id, auftragsname, titel)
`;

/** EK (Vergütung netto) wird nur geladen, wo er auch angezeigt wird. */
function vertragSelect(detail) {
  return vertragEkSichtbar(detail) ? `${VERTRAG_SELECT}, verguetung_netto` : VERTRAG_SELECT;
}

function linieDerSicht(detail) {
  const einzigeLinie = (detail.linien || []).length <= 1;
  return einzigeLinie ? null : effectiveLinie(detail, 'vertraege');
}

async function kooperationenDerSicht(db, detail, briefingId) {
  let query = db.from('kooperationen').select('id');
  if (detail.produktionId) query = query.eq('produktion_id', detail.produktionId);
  else if (detail.kampagneId) query = query.eq('kampagne_id', detail.kampagneId);
  if (briefingId) query = scopeKoopsByLinie(query, briefingId);
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.id);
}

function kampagneFilter(detail) {
  return (query) => query.eq('kampagne_id', detail.kampagneId).order('created_at', { ascending: false });
}

async function vertraegeWhere(db, detail, column, ids) {
  if (!ids.length) return [];
  const result = await batchInQuery(
    db.from('vertraege'),
    vertragSelect(detail),
    column,
    ids,
    kampagneFilter(detail)
  );
  if (result.error) throw new Error(result.error.message);
  return result.data || [];
}

async function vertraegeDerProduktion(db, detail) {
  const { data, error } = await kampagneFilter(detail)(
    scopeByProduktion(db.from('vertraege').select(vertragSelect(detail)), detail.produktionId)
  );
  if (error) throw new Error(error.message);
  return data || [];
}

function zusammenfuehren(listen) {
  const nachId = new Map();
  for (const liste of listen) {
    for (const row of liste) {
      if (row?.id) nachId.set(row.id, row);
    }
  }
  return [...nachId.values()].sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
}

export async function loadKampagneVertraege(detail, db = window.supabase) {
  // Kunden und Gäste bekommen nichts, auch keine Abfrage (die Datenbank sperrt sie zusätzlich)
  if (!vertragstabErlaubt(detail)) return [];
  const briefingId = linieDerSicht(detail);
  const koopIds = await kooperationenDerSicht(db, detail, briefingId);
  if (briefingId && !koopIds.length) return [];

  const teile = [];
  // Ohne gewählte Linie bleibt jeder Vertrag der Produktion sichtbar, auch ohne Kooperation.
  if (!briefingId) teile.push(await vertraegeDerProduktion(db, detail));
  if (koopIds.length) {
    teile.push(await vertraegeWhere(db, detail, 'kooperation_id', koopIds));
    const verknuepft = await vertraegeWhere(
      db,
      detail,
      'id',
      await vertragIdsUeberJunction(db, koopIds)
    );
    teile.push(verknuepft);
  }
  return zusammenfuehren(teile);
}

async function vertragIdsUeberJunction(db, koopIds) {
  const result = await batchInQuery(
    db.from('vertrag_kooperation'),
    'vertrag_id',
    'kooperation_id',
    koopIds
  );
  if (result.error) throw new Error(result.error.message);
  return [...new Set((result.data || []).map((row) => row.vertrag_id).filter(Boolean))];
}
