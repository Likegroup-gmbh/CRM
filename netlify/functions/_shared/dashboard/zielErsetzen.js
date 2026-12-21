// _shared/dashboard/zielErsetzen.js
// Upload-Ziel "ersetzen": Rohmaterial, das das Team "Zum Ersetzen markiert" hat, laedt der Creator
// unter demselben Namen neu hoch. Neue Version desselben SharePoint-Items (der Verlauf behaelt die
// alte), danach ist die Markierung weg und die Datei wieder in Sichtung. Ohne Markierung kein Ersetzen:
// im Dashboard kann der Creator nichts loeschen oder ueberschreiben.

const { istUuid } = require('../ablage/konfig');
const { AblageFehler } = require('../ablage/http');
const { upsert } = require('../ablage/asset');
const { sessionEroeffnen, ersetzenKontext } = require('../ablage/schreiben-session');
const R = require('./medienRegeln');

const nichtMarkiert = () => new AblageFehler(409, 'Diese Datei ist nicht zum Ersetzen markiert.', 'nicht_markiert');

async function ladeMarkiert(supabase, z, assetId) {
  if (!istUuid(assetId)) return null;
  const { data, error } = await supabase.from('kooperation_rohmaterial_asset').select('*').eq('id', assetId).maybeSingle();
  if (error) throw error;
  if (!data || data.kooperation_id !== z.kooperationId || !data.sichtung) return null;
  return data;
}

/** Gleicher Name, nur die Endung der neuen Datei. */
function gleicherName(alt, ext) {
  const basis = String(alt || '').replace(/\.[a-z0-9]{1,5}$/i, '');
  return `${basis}.${ext}`;
}

async function start({ supabase, ablage, z, body }) {
  const row = await ladeMarkiert(supabase, z, body.assetId);
  if (!row) throw new AblageFehler(404, 'Datei nicht gefunden');
  if (!row.ersetzen_grund) throw nichtMarkiert();
  if (row.ablage !== 'sharepoint' || row.drive_id !== ablage.sp.driveId || !row.item_id) {
    throw new AblageFehler(409, 'Diese Datei kann hier nicht ersetzt werden.', 'andere_ablage');
  }
  const datei = R.pruefeDatei(R.ZIEL.rohmaterial, body);
  const altItem = await ablage.sp.item(row.item_id, 'id,name,parentReference,webUrl');
  if (!altItem?.id) throw new AblageFehler(404, 'Datei nicht gefunden');
  const name = gleicherName(altItem.name, datei.ext);
  const ordnerPfad = String(row.file_path || '').split('/').slice(0, -1).join('/');

  return sessionEroeffnen({ supabase, sp: ablage.sp, driveId: ablage.sp.driveId }, {
    benutzer: { id: null },
    typ: 'roh',
    ordner: { item_id: altItem.parentReference?.id, pfad: ordnerPfad },
    name,
    groesse: datei.groesse,
    altItem,
    kontext: {
      typ: 'roh',
      kooperation_id: z.kooperationId,
      ordner_pfad: ordnerPfad,
      ersetzen_id: row.id,
      ...ersetzenKontext(altItem, name),
      asset_extra: { original_name: datei.name.slice(0, 255) },
      dashboard: { ziel: 'ersetzen', zugang_id: z.zugangId, kooperation_id: z.kooperationId },
    },
  });
}

async function fertig({ supabase, z, up, commit, jetzt = () => new Date() }) {
  const k = up.kontext || {};
  const row = await ladeMarkiert(supabase, z, k.ersetzen_id);
  if (!row || row.item_id !== commit.item_id) throw nichtMarkiert();
  const werte = {
    ablage: commit.ablage,
    drive_id: commit.drive_id,
    item_id: commit.item_id,
    etag: commit.etag,
    ctag: commit.ctag,
    file_url: commit.file_url,
    file_path: commit.file_path,
    file_name: commit.file_name,
    file_size: commit.file_size,
    breite: commit.breite,
    hoehe: commit.hoehe,
    original_name: k.asset_extra?.original_name || row.original_name,
    sichtung: 'in_sichtung',
    angenommen_am: null,
    angenommen_von: null,
    ersetzen_grund: null,
    ersetzen_markiert_am: null,
    ersetzen_markiert_von: null,
  };
  const { row: neu } = await upsert(supabase, 'roh', werte, { uploadedBy: row.uploaded_by || null, jetzt: jetzt().toISOString() });
  return { id: neu.id, datei: { name: neu.original_name || neu.file_name }, sichtung: neu.sichtung };
}

module.exports = { start, fertig };
