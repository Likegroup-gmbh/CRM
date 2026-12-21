// _shared/dashboard/zielVertrag.js
// Upload-Ziel "vertrag": der Creator laedt das unterschriebene PDF hoch. Es landet als Dateisatz
// "eingereicht" am Vertrag (Status zur_pruefung), im Vertrags-Ordner der Ablage neben dem erzeugten PDF.
// Unterschrieben wird der Vertrag erst, wenn das Team im CRM bestaetigt.

const dokument = require('../ablage/dokument');
const { dateiname } = require('../ablage/pfad');
const { sessionEroeffnen } = require('../ablage/schreiben-session');
const { AblageFehler } = require('../ablage/http');

const TYP = 'vertrag_eingereicht';
const MAX_BYTES = 20 * 1024 * 1024;
const OFFEN = new Set(['herunterladen', 'unterschreiben', 'erneut']);
const OFFENE_STATUS = ['erstellt', 'gesendet', 'verzoegert'];

function nichtOffen() {
  return new AblageFehler(409, 'Der Vertrag wartet gerade nicht auf deine Unterschrift.', 'nicht_offen');
}

function pruefeDatei(body) {
  const name = String(body.fileName || '').trim();
  const groesse = Number(body.fileSize);
  if (!/\.pdf$/i.test(name)) throw new AblageFehler(400, 'Bitte lade den Vertrag als PDF hoch.', 'bad_type');
  if (!(groesse > 0)) throw new AblageFehler(400, 'Die Datei ist leer.', 'empty');
  if (groesse > MAX_BYTES) throw new AblageFehler(413, 'Die Datei ist zu groß (max. 20 MB).', 'too_large');
  return { name, groesse };
}

async function start({ supabase, ablage, z, body }) {
  if (!z.vertrag || !OFFEN.has(z.vertrag.zustand)) throw nichtOffen();
  const { name, groesse } = pruefeDatei(body);
  const bezug = await dokument.ladeBezug(supabase, TYP, z.vertrag.id);
  if (!bezug?.unternehmen) throw new AblageFehler(409, 'Der Vertrag kann gerade nicht abgelegt werden.', 'ohne_unternehmen');
  const ordner = await ablage.ordner.dokumentKette(bezug.unternehmen, 'vertraege', dokument.dokumentEbenen(TYP, bezug));
  return sessionEroeffnen({ supabase, sp: ablage.sp, driveId: ablage.sp.driveId }, {
    benutzer: { id: null },
    typ: TYP,
    ordner,
    name: dateiname(name, 100) || 'Vertrag.pdf',
    groesse,
    kontext: {
      typ: TYP,
      bezug_id: z.vertrag.id,
      ordner_pfad: ordner.pfad,
      link_item_id: ordner.item_id,
      dashboard: { ziel: 'vertrag', zugang_id: z.zugangId, kooperation_id: z.kooperationId },
    },
  });
}

/** Nach dem Commit: Dateisatz "eingereicht" schreiben, nur solange der Vertrag noch offen ist. */
async function fertig({ supabase, z, up, commit, jetzt = () => new Date() }) {
  if (!z.vertrag || up.kontext?.bezug_id !== z.vertrag.id || !OFFEN.has(z.vertrag.zustand)) throw nichtOffen();
  const { data, error } = await supabase
    .from('vertraege')
    .update({
      eingereicht_ablage: 'sharepoint',
      eingereicht_drive_id: commit.drive_id,
      eingereicht_item_id: commit.item_id,
      eingereicht_url: commit.file_url,
      eingereicht_path: commit.file_path,
      eingereicht_am: jetzt().toISOString(),
      eingereicht_von: String(z.name || '').slice(0, 80) || null,
      zurueckgewiesen_am: null,
      zurueckgewiesen_von: null,
      zurueckgewiesen_grund: null,
    })
    .eq('id', z.vertrag.id)
    .in('status', OFFENE_STATUS)
    .select('id, status');
  if (error) throw error;
  if (!data?.length) throw nichtOffen();
  return { zustand: 'pruefung', datei: { name: commit.file_name } };
}

module.exports = { start, fertig, TYP, MAX_BYTES };
