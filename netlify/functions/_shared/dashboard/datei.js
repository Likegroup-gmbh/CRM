// _shared/dashboard/datei.js
// Kurzlebiger Download-Link fuer Dateien, die der Creator im Dashboard sehen darf.
// Welche Datei erlaubt ist, haengt am geprueften Zugriff (Edge Function), nie am Body.

const dokument = require('../ablage/dokument');
const { createLesen } = require('../ablage/lesen');
const { AblageFehler } = require('../ablage/http');

const DATEIEN = {
  vertrag: { typ: 'vertrag', id: (z) => z.vertrag?.id },
  vertrag_eingereicht: { typ: 'vertrag_eingereicht', id: (z) => (z.vertrag?.zustand === 'pruefung' ? z.vertrag.id : null) },
  vertrag_unterschrieben: { typ: 'vertrag_unterschrieben', id: (z) => (z.vertrag?.zustand === 'unterschrieben' ? z.vertrag.id : null) },
};

async function dateiLink({ supabase, ablage }, z, body) {
  const def = DATEIEN[body.datei];
  const id = def?.id(z);
  if (!id) throw new AblageFehler(404, 'Datei nicht gefunden');
  const { tabelle } = dokument.DOKUMENT[def.typ];
  const { data: row, error } = await supabase.from(tabelle).select(dokument.spaltenSelect(def.typ)).eq('id', id).maybeSingle();
  if (error) throw error;
  if (!row) throw new AblageFehler(404, 'Datei nicht gefunden');
  const links = await createLesen({ supabase, ablage }).dokumentLinks([{ typ: def.typ, row, key: 'datei' }]);
  const url = links.get('datei')?.url;
  if (!url) throw new AblageFehler(404, 'Datei nicht gefunden');
  if (body.datei === 'vertrag') await ersterDownload(supabase, id);
  return { url };
}

/** Erster Download im Dashboard schaltet den Schritt "Herunterladen" auf erledigt. */
async function ersterDownload(supabase, vertragId) {
  const { error } = await supabase.from('vertraege')
    .update({ dashboard_heruntergeladen_am: new Date().toISOString() })
    .eq('id', vertragId)
    .is('dashboard_heruntergeladen_am', null);
  if (error) throw error;
}

module.exports = { dateiLink, ersterDownload, DATEIEN };
