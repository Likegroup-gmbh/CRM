// _shared/dashboard/upload.js
// Upload aus dem Creator-Dashboard in drei Schritten: start (Upload-Session in SharePoint),
// fertig (Commit pruefen, Fach-Zeile schreiben), verwerfen. Commit und Verwerfen sind dieselben
// wie im CRM (schreiben.js); hier kommt nur dazu, dass der Upload zu diesem Dashboard-Zugang und
// dieser Kooperation gehoert. Was ein Ziel schreibt, steht je Ziel in ziel*.js.

const { istUuid } = require('../ablage/konfig');
const { AblageFehler } = require('../ablage/http');
const { createSchreiben } = require('../ablage/schreiben');
const zielVertrag = require('./zielVertrag');
const zielMedien = require('./zielMedien');
const zielErsetzen = require('./zielErsetzen');

const ZIELE = {
  vertrag: zielVertrag,
  video: zielMedien,
  rawcut: zielMedien,
  bilder: zielMedien,
  story: zielMedien,
  rohmaterial: zielMedien,
  ersetzen: zielErsetzen,
};

function nichtKonfiguriert() {
  return new AblageFehler(503, 'Der Upload ist gerade nicht verfügbar. Bitte versuche es später erneut.', 'nicht_konfiguriert');
}

function createDashboardUpload({ supabase, ablage, jetzt = () => new Date() }) {
  const schreiben = createSchreiben({ supabase, ablage, jetzt });

  async function eigenerUpload(body, z) {
    if (!istUuid(body.uploadId)) throw new AblageFehler(400, 'uploadId fehlt');
    const { data: up, error } = await supabase.from('ablage_upload').select('*').eq('id', body.uploadId).maybeSingle();
    if (error) throw error;
    const d = up?.kontext?.dashboard;
    if (!up || !d || d.zugang_id !== z.zugangId || d.kooperation_id !== z.kooperationId || !ZIELE[d.ziel]) {
      throw new AblageFehler(404, 'Upload nicht gefunden');
    }
    return up;
  }

  async function start(body, z) {
    const ziel = ZIELE[body.ziel];
    if (!ziel) throw new AblageFehler(400, 'Unbekanntes Upload-Ziel');
    if (!ablage?.sp) throw nichtKonfiguriert();
    return ziel.start({ supabase, ablage, z, body });
  }

  async function fertig(body, z) {
    if (!ablage?.sp) throw nichtKonfiguriert();
    const up = await eigenerUpload(body, z);
    const commit = await schreiben.uploadCommit({ benutzer: null, body: { upload_id: up.id, item_id: body.itemId || undefined } });
    try {
      return await ZIELE[up.kontext.dashboard.ziel].fertig({ supabase, z, up, commit, jetzt });
    } catch (err) {
      await schreiben.uploadVerwerfen({ benutzer: null, body: { upload_id: up.id } }).catch(() => {});
      throw err;
    }
  }

  async function verwerfen(body, z) {
    const up = await eigenerUpload(body, z);
    return schreiben.uploadVerwerfen({ benutzer: null, body: { upload_id: up.id } });
  }

  return { start, fertig, verwerfen };
}

module.exports = { createDashboardUpload, ZIELE };
