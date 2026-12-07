// videoTabRender.js
// Inhalt des Video-Tabs im Upload-Drawer (`h` = VideoTabHandler): Gruppen je Feedbackschleife
// (neueste oben) und die Finale Version mit einem Slot je Format. Die Zielgruppe trägt Dropzone,
// Export-Hinweis, Meldungen, laufende Uploads und die gewählten Dateien.

import { FINAL_VARIANTS, MAX_VERSIONS } from '../../core/VideoUploadUtils.js';
import { escapeHtml as esc } from '../../core/format.js';
import { exportHinweisHtml } from '../../core/media/exportHinweis.js';
import { aktionsZeileHtml, dropzoneHtml, eintraegeHtml, gruppeHtml } from './upload/uploadBausteine.js';
import { anzahl, assetName, datumText, groesseText, metaText } from './upload/uploadFormat.js';
import { jobDateien, jobEintrag } from './upload/uploadFortschritt.js';
import { istBereit } from './upload/uploadPane.js';
import { finalChip, spiegelEintrag, spiegelQuelle } from './videoTabFinal.js';
import { videoChips } from './videoTabQueue.js';

export const VIDEO_KINDS = ['video', 'video-replace'];

function bestandEintrag(h, a) {
  const quelle = spiegelQuelle(h, a);
  if (quelle) return spiegelEintrag(h, a, quelle);
  const key = `video:${a.id}`;
  const aktionen = [];
  if (!a.is_final) {
    aktionen.push({
      aktion: 'ersetzen', icon: 'arrow-path', titel: 'Ersetzen', klasse: 'existing-video-replace',
      attrs: ` data-id="${esc(a.id)}" data-version="${a.version_number || 1}" data-variant="${esc(a.variant_name || '')}"`,
    });
  }
  aktionen.push({ aktion: 'loeschen', icon: 'trash-alt', titel: 'Löschen', klasse: 'existing-video-delete', attrs: ` data-id="${esc(a.id)}"` });
  return {
    art: 'bestand',
    key,
    name: assetName(a),
    metaHtml: esc(metaText(datumText(a.created_at), groesseText(a.file_size))),
    posterKey: key,
    poster: h._posterSpeicher.url(key),
    typIcon: 'film',
    format: a.is_final ? (a.variant_name || '–') : null,
    tags: h._istFrisch(a) ? [{ text: 'Hochgeladen', ton: 'success' }] : [],
    chips: a.is_final ? [] : [finalChip(h, a)],
    aktionen,
  };
}

function neueEintraege(h) {
  return h._queue
    .map((q, i) => ({ q, i }))
    .filter(({ q }) => istBereit(q))
    .map(({ q, i }) => h._neuEintrag(q, i, { chips: videoChips(h, q, i), removeKlasse: 'video-file-remove' }));
}

/** Inhalt der Zielgruppe: Ablage oben, darunter Uploads, neue und vorhandene Dateien. */
function zielInhalt(h, bestand, ablage) {
  const jobs = jobDateien(h.drawer.videoId, VIDEO_KINDS, h._eigeneJobs).map(d => jobEintrag(d));
  return `
    <div class="ud-ablage">
      ${dropzoneHtml({ id: 'video-upload-dropzone', was: 'Videos', hinweis: `Ablage: ${ablage} · MP4, MOV, MKV · max. 2 GB` })}
      ${exportHinweisHtml({ kompakt: true })}
    </div>
    ${h._meldungenHtml()}
    ${eintraegeHtml([...jobs, ...neueEintraege(h), ...bestand], h.ansicht, { id: 'video-upload-queue' })}`;
}

function rundeGruppe(h, runde, { max, istZiel, assets }) {
  const bestand = assets.map(a => bestandEintrag(h, a));
  const neu = istZiel ? h._queue.filter(istBereit).length : 0;
  let badge = null;
  if (runde === max) badge = { text: 'aktuell', ton: 'success' };
  else if (runde > max) badge = { text: 'neu', ton: 'info' };
  return gruppeHtml({
    schluessel: `fs-${runde}`,
    titel: `Feedbackschleife ${runde}`,
    punkt: runde >= max ? 'aktuell' : 'alt',
    badge,
    zaehler: metaText(assets.length ? anzahl(assets.length, 'Datei', 'Dateien') : '', neu ? `${neu} neu` : ''),
    offen: h._gruppeOffen(`fs-${runde}`, istZiel || h.ansicht === 'liste'),
    inhalt: istZiel ? zielInhalt(h, bestand, `Feedbackschleife ${runde}`) : eintraegeHtml(bestand, h.ansicht),
  });
}

function finaleGruppe(h, finals, { istZiel }) {
  const eintraege = [];
  for (const v of FINAL_VARIANTS) {
    const belegt = finals.filter(a => a.variant_name === v);
    if (belegt.length) {
      eintraege.push(...belegt.map(a => bestandEintrag(h, a)));
    } else {
      eintraege.push({
        art: 'leer', key: `leer:${v}`, format: v, name: 'Noch keine Datei',
        knopf: { aktion: 'finale-waehlen', label: 'Datei wählen', attrs: ` data-variante="${v}"` },
      });
    }
  }
  eintraege.push(...finals.filter(a => !FINAL_VARIANTS.includes(a.variant_name)).map(a => bestandEintrag(h, a)));
  const formate = FINAL_VARIANTS.filter(v => finals.some(a => a.variant_name === v)).length;
  return gruppeHtml({
    schluessel: 'finale',
    titel: 'Finale Version',
    punkt: 'finale',
    zaehler: `${formate} von ${FINAL_VARIANTS.length} Formaten`,
    offen: h._gruppeOffen('finale', istZiel || h.ansicht === 'liste'),
    inhalt: istZiel ? zielInhalt(h, eintraege, 'Finale Version') : eintraegeHtml(eintraege, h.ansicht),
  });
}

function rundenZeile(max, ziel) {
  if (max === 0) return '';
  if (ziel > max) return aktionsZeileHtml({ aktion: 'runde-zurueck', iconName: 'undo', text: `Doch in Feedbackschleife ${max} ablegen` });
  if (max >= MAX_VERSIONS) return '';
  return aktionsZeileHtml({ aktion: 'runde-starten', iconName: 'plus', text: `Feedbackschleife ${max + 1} starten` });
}

export function videoTabInhaltHtml(h) {
  if (!h._geladen) return '<div class="ud-laden">Lade …</div>';
  const loops = h._existingAssets.filter(a => !a.is_final);
  const finals = h._existingAssets.filter(a => a.is_final);
  const finaleOben = !!h.drawer.preselectFinal;
  const ziel = h._ziel();
  const runden = new Set(loops.map(a => a.version_number || 1));
  const max = Math.max(0, ...runden);
  if (!finaleOben) runden.add(ziel);

  const rundenHtml = [...runden].sort((a, b) => b - a).map(r => rundeGruppe(h, r, {
    max, istZiel: !finaleOben && r === ziel, assets: loops.filter(a => (a.version_number || 1) === r),
  }));
  const finaleHtml = finaleGruppe(h, finals, { istZiel: finaleOben });
  const gruppen = finaleOben ? [finaleHtml, ...rundenHtml] : [...rundenHtml, finaleHtml];
  return `${finaleOben ? '' : rundenZeile(max, ziel)}${gruppen.join('')}`;
}
