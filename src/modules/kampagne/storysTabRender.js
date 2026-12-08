// storysTabRender.js
// Inhalt des Storys-Tabs im Upload-Drawer (`h` = StorysTabHandler): Gruppen je Feedbackschleife
// über alle Storys, danach die Finale Version je Story. Aufbau wie im Video-Tab.

import { MAX_VERSIONS } from '../../core/VideoUploadUtils.js';
import { escapeHtml as esc } from '../../core/format.js';
import { exportHinweisHtml } from '../../core/media/exportHinweis.js';
import { aktionsZeileHtml, dropzoneHtml, eintraegeHtml, gruppeHtml } from './upload/uploadBausteine.js';
import { anzahl, datumText, groesseText, metaText } from './upload/uploadFormat.js';
import { jobDateien, jobEintrag } from './upload/uploadFortschritt.js';
import { istBereit } from './upload/uploadPane.js';
import { storyChips } from './storysTabQueue.js';
import { finalChip, spiegelEintrag, spiegelQuelle, storyDateiName } from './storysTabFinal.js';

export const STORY_KINDS = ['storys'];

function bestandEintrag(h, slot, a) {
  const quelle = spiegelQuelle(slot, a);
  if (quelle) return spiegelEintrag(h, slot, a, quelle);
  const key = `story:${a.id}`;
  return {
    art: 'bestand',
    key,
    name: storyDateiName(slot, a),
    metaHtml: esc(metaText(`Story ${slot.slot_index}`, datumText(a.created_at), groesseText(a.file_size))),
    posterKey: key,
    poster: h._posterSpeicher.url(key),
    typIcon: 'film',
    format: a.is_final ? (a.variant_name || '–') : null,
    tags: h._istFrisch(a) ? [{ text: 'Hochgeladen', ton: 'success' }] : [],
    chips: a.is_final ? [] : [finalChip(slot, a)],
    aktionen: [{ aktion: 'loeschen', icon: 'trash-alt', titel: 'Löschen', klasse: 'existing-story-delete', attrs: ` data-id="${esc(a.id)}"` }],
  };
}

const sortiert = slots => [...slots].sort((a, b) => (a.slot_index || 0) - (b.slot_index || 0));

function zielInhalt(h, bestand, runde) {
  const jobs = jobDateien(h.drawer.videoId, STORY_KINDS, h._eigeneJobs).map(d => jobEintrag(d));
  const neu = h._queue
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => istBereit(q))
    .map(({ q, i }) => h._neuEintrag(q, i, { chips: storyChips(h, q, i), removeKlasse: 'storys-file-remove' }));
  return `
    <div class="ud-ablage">
      ${dropzoneHtml({ id: 'storys-upload-dropzone', was: 'Story-Videos', hinweis: `Ablage: Feedbackschleife ${runde} · Story wählbar je Datei · max. 2 GB` })}
      ${exportHinweisHtml({ kompakt: true })}
    </div>
    ${h._meldungenHtml()}
    ${eintraegeHtml([...jobs, ...neu, ...bestand], h.ansicht, { id: 'storys-preview-list' })}`;
}

function rundeGruppe(h, runde, { max, istZiel }) {
  const bestand = sortiert(h._storySlots).flatMap(slot => slot.assets
    .filter(a => !a.is_final && a.version_number === runde)
    .map(a => bestandEintrag(h, slot, a)));
  const neu = istZiel ? h._queue.filter(istBereit).length : 0;
  let badge = null;
  if (runde === max) badge = { text: 'aktuell', ton: 'success' };
  else if (runde > max) badge = { text: 'neu', ton: 'info' };
  return gruppeHtml({
    schluessel: `fs-${runde}`,
    titel: `Feedbackschleife ${runde}`,
    punkt: runde >= max ? 'aktuell' : 'alt',
    badge,
    zaehler: metaText(bestand.length ? anzahl(bestand.length, 'Datei', 'Dateien') : '', neu ? `${neu} neu` : ''),
    offen: h._gruppeOffen(`fs-${runde}`, istZiel || h.ansicht === 'liste'),
    inhalt: istZiel ? zielInhalt(h, bestand, runde) : eintraegeHtml(bestand, h.ansicht),
  });
}

function finaleGruppe(h) {
  const slots = sortiert(h._storySlots);
  const eintraege = slots.flatMap((slot) => {
    const finals = slot.assets.filter(a => a.is_final);
    if (finals.length) return finals.map(a => bestandEintrag(h, slot, a));
    const ohneDateien = slot.assets.length === 0;
    return [{
      art: 'leer',
      key: `leer:${slot.id}`,
      typIcon: 'film',
      name: `Story ${slot.slot_index}`,
      metaHtml: esc(ohneDateien ? 'Keine Dateien' : 'Noch keine Finale Version'),
      knopf: { aktion: 'finale-waehlen', label: 'Datei wählen', attrs: ` data-slot="${esc(slot.id)}"` },
      aktionen: ohneDateien
        ? [{ aktion: 'slot-loeschen', icon: 'trash-alt', titel: 'Story löschen', klasse: 'existing-story-slot-delete', attrs: ` data-slot="${esc(slot.id)}"` }]
        : [],
    }];
  });
  const mitFinale = slots.filter(s => s.assets.some(a => a.is_final)).length;
  return gruppeHtml({
    schluessel: 'finale',
    titel: 'Finale Version',
    punkt: 'finale',
    zaehler: slots.length ? `${mitFinale} von ${anzahl(slots.length, 'Story', 'Storys')}` : '',
    offen: h._gruppeOffen('finale', h.ansicht === 'liste'),
    inhalt: slots.length
      ? eintraegeHtml(eintraege, h.ansicht)
      : '<p class="ud-leer-text">Finale Versionen gibt es, sobald eine Story hochgeladen ist.</p>',
  });
}

function rundenZeile(max, ziel) {
  if (max === 0) return '';
  if (ziel > max) return aktionsZeileHtml({ aktion: 'runde-zurueck', iconName: 'undo', text: `Doch in Feedbackschleife ${max} ablegen` });
  if (max >= MAX_VERSIONS) return '';
  return aktionsZeileHtml({ aktion: 'runde-starten', iconName: 'plus', text: `Feedbackschleife ${max + 1} starten` });
}

export function storysTabInhaltHtml(h) {
  if (!h._initialized) return '<div class="ud-laden">Lade …</div>';
  const max = h._maxRunde();
  const ziel = h._ziel();
  const runden = new Set(h._storySlots.flatMap(s => s.existingVersions || []));
  runden.add(ziel);
  const gruppen = [...runden].sort((a, b) => b - a).map(r => rundeGruppe(h, r, { max, istZiel: r === ziel }));
  return `${rundenZeile(max, ziel)}${gruppen.join('')}${finaleGruppe(h)}`;
}
