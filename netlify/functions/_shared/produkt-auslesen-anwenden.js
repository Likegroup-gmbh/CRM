// _shared/produkt-auslesen-anwenden.js
// Ausgelesenes direkt ins Produkt schreiben, wenn der Job auf ein Produkt zeigt (extract_jobs.entity_id).
// So läuft das Befüllen zu Ende, auch wenn der Tab, der angelegt hat, längst zu ist.
//
// Gleiche Regeln wie im Browser (src/modules/briefing/create/briefingProduktSync.js, ADR 0074):
// nur leere Spalten, ein Platzhalter-Name gilt als leer, Bilder nur für ein Produkt ohne Bilder.
// ProduktAuslesenServer.test.js hält beide Fassungen gleich.
//
// Rechte: Spalten schreibt der Client mit dem JWT des Aufrufers, RLS entscheidet. Nur wenn das
// durchgeht, verschiebt die Service-Rolle die Temp-Bilder und legt produkt_bilder an.

const crypto = require('crypto');

const AUSLESE_SPALTEN = [
  'name', 'url', 'kurzbeschreibung', 'usp', 'pain_points', 'loesung', 'einsatzsituation',
  'preis_von', 'preis_bis', 'preis_uvp', 'inhaltsstoffe', 'erlaubte_claims', 'verbotene_claims', 'rechtliche_hinweise'
];
const PLATZHALTER_PRAEFIX = 'Produkt von ';
const BUCKET = 'produkte';
const MAX_BILDER = 5;

function leer(v) {
  return v == null || String(v).trim() === '';
}

function istPlatzhalter(name) {
  return leer(name) || String(name).startsWith(PLATZHALTER_PRAEFIX) || name === 'Produkt';
}

function zahl(v) {
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

/** Ausgelesenes nur für leere Spalten. Ein Platzhalter-Name gilt als leer. */
function auslesenAenderungen(produkt, fields) {
  const patch = {};
  for (const spalte of AUSLESE_SPALTEN) {
    const wert = fields?.[spalte]?.value;
    if (leer(wert)) continue;
    const vorhanden = produkt?.[spalte];
    const frei = spalte === 'name' ? istPlatzhalter(vorhanden) : leer(vorhanden);
    if (!frei) continue;
    const neu = spalte.startsWith('preis_') ? zahl(wert) : String(wert).trim();
    if (neu != null) patch[spalte] = neu;
  }
  return patch;
}

async function uebernehmeBilder(service, produktId, images) {
  if (!images?.length) return 0;
  const { count, error } = await service
    .from('produkt_bilder')
    .select('id', { count: 'exact', head: true })
    .eq('produkt_id', produktId);
  if (error || count) return 0;

  let position = 0;
  for (const bild of images.slice(0, MAX_BILDER)) {
    const endung = String(bild.storage_pfad || '').split('.').pop() || 'avif';
    const ziel = `${produktId}/${crypto.randomUUID()}.${endung}`;
    const { error: moveError } = await service.storage.from(BUCKET).move(bild.storage_pfad, ziel);
    if (moveError) {
      console.warn(`⚠️ produkt-auslesen: Bild nicht übernommen (${moveError.message})`);
      continue;
    }
    const { error: insertError } = await service.from('produkt_bilder').insert({
      produkt_id: produktId,
      storage_pfad: ziel,
      quelle_url: bild.quelle_url || null,
      position,
      ist_hauptbild: position === 0
    });
    if (insertError) {
      console.warn(`⚠️ produkt-auslesen: Bildzeile nicht angelegt (${insertError.message})`);
      continue;
    }
    position += 1;
  }
  return position;
}

/**
 * @param {{ caller: object, service: object, produktId: string, fields: object, images?: Array }} opts
 * @returns {Promise<{ felder: string[], bilder: number, grund?: string }>}
 */
async function wendeProduktAuslesenAn({ caller, service, produktId, fields, images = [] }) {
  if (!caller || !produktId) return { felder: [], bilder: 0, grund: 'Kein Aufrufer oder Produkt' };

  const { data: produkt, error } = await caller
    .from('produkt')
    .select(`id, ${AUSLESE_SPALTEN.join(', ')}`)
    .eq('id', produktId)
    .maybeSingle();
  if (error || !produkt) return { felder: [], bilder: 0, grund: 'Produkt nicht sichtbar' };

  const patch = auslesenAenderungen(produkt, fields);
  // Ohne Patch prüft ein leeres Update (id auf sich selbst) trotzdem das Schreibrecht für die Bilder
  const { data: geschrieben, error: updateError } = await caller
    .from('produkt')
    .update(Object.keys(patch).length ? patch : { id: produktId })
    .eq('id', produktId)
    .select('id');
  if (updateError || !geschrieben?.length) return { felder: [], bilder: 0, grund: 'Kein Schreibrecht am Produkt' };

  let bilder = 0;
  try {
    bilder = await uebernehmeBilder(service, produktId, images);
  } catch (e) {
    console.warn(`⚠️ produkt-auslesen: Bilder nicht übernommen (${e.message})`);
  }
  return { felder: Object.keys(patch), bilder };
}

module.exports = { wendeProduktAuslesenAn, auslesenAenderungen, AUSLESE_SPALTEN };
