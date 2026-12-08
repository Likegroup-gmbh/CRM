// bilderTabRender.js
// Inhalt des Stills-Tabs im Upload-Drawer (`h` = BilderTabHandler): Stills dieses Videos je
// Feedbackschleife und Finale, danach unzugeordnete Stills und die anderer Videos der Kooperation
// (mit Zuordnung). Raster mit quadratischen Kacheln.

import { MAX_VERSIONS } from '../../core/VideoUploadUtils.js';
import { escapeHtml as esc } from '../../core/format.js';
import { aktionsZeileHtml, dropzoneHtml, eintraegeHtml, gruppeHtml } from './upload/uploadBausteine.js';
import { anzahl, assetName, datumText, groesseText, metaText, rundeKurz } from './upload/uploadFormat.js';
import { finalChip, spiegelEintrag, spiegelQuelle } from './bilderTabFinal.js';

const videoLabel = v => `Video ${v.position || 1}${v.thema ? ` – ${v.thema}` : ''}`;

function videoChip(h, img) {
  const videos = h._koopVideos();
  if (!videos.length) return [];
  return [{
    feld: 'bilder-video-select',
    itemId: img.id,
    titel: 'Video zuordnen',
    label: videos.find(v => v.id === img.video_id) ? videoLabel(videos.find(v => v.id === img.video_id)) : 'Video zuordnen',
    optionen: [{ value: '', label: 'Nicht zugeordnet', selected: !img.video_id }]
      .concat(videos.map(v => ({ value: v.id, label: videoLabel(v), selected: img.video_id === v.id }))),
  }];
}

/** Chips eines vorhandenen Stills: Video zuordnen (fremde Stills) bzw. "Als final" (Feedbackschleife dieses Videos). */
function bestandChips(h, img, zuordnen) {
  if (zuordnen) return videoChip(h, img);
  return img.is_final ? [] : [finalChip(h, img)];
}

function bestandEintrag(h, img, { zuordnen = false } = {}) {
  const quelle = spiegelQuelle(h, img);
  if (quelle) return spiegelEintrag(h, img, quelle);
  const key = `still:${img.id}`;
  return {
    art: 'bestand',
    key,
    name: assetName(img),
    metaHtml: esc(metaText(datumText(img.created_at), groesseText(img.file_size))),
    posterKey: key,
    poster: h._posterSpeicher.url(key),
    typIcon: 'photo',
    tags: h._istFrisch(img) ? [{ text: 'Hochgeladen', ton: 'success' }] : [],
    chips: bestandChips(h, img, zuordnen),
    aktionen: [{ aktion: 'loeschen', icon: 'trash-alt', titel: 'Löschen', klasse: 'existing-image-delete', attrs: ` data-id="${esc(img.id)}"` }],
  };
}

function versionChip(h, q, idx) {
  const optionen = Array.from({ length: MAX_VERSIONS }, (_, k) => k + 1).map(v => ({
    value: String(v),
    label: `Feedbackschleife ${v}`,
    zusatz: h._existingVersions.includes(v) ? 'hinzufügen' : 'neu',
    selected: !q.isFinal && q.versionNumber === v,
  }));
  optionen.push({ trenner: true }, { value: 'final', label: 'Finale Version', selected: !!q.isFinal });
  return { feld: 'bilder-version-select', itemId: idx, label: q.isFinal ? 'Finale' : rundeKurz(q.versionNumber), titel: 'Ablage', optionen };
}

function neuEintrag(h, q, idx) {
  const z = h._neuEintrag(q, idx, { chips: h._isUploadingImages ? [] : [versionChip(h, q, idx)], typIcon: 'photo', removeKlasse: 'bilder-file-remove' });
  z.format = null;
  if (!h._isUploadingImages) return z;
  z.aktionen = [];
  z.chips = [];
  if (q.status === 'laeuft') z.fortschritt = { prozent: q.prozent || 0, text: 'Wird hochgeladen …' };
  else z.metaHtml = esc(metaText(groesseText(q.file.size), q.status === 'fertig' ? 'Fertig' : 'Wartet'));
  z.art = q.status === 'laeuft' ? 'laeuft' : (q.status === 'fertig' ? 'fertig' : 'wartet');
  return z;
}

function zielInhalt(h, bestand, ablage) {
  const neu = h._queue.map((q, i) => neuEintrag(h, q, i));
  return `
    <div class="ud-ablage">
      ${dropzoneHtml({ id: 'bilder-upload-dropzone', was: 'Bilder', iconName: 'photo', hinweis: `Ablage: ${ablage} · JPG, PNG, WebP, HEIC · max. 50 MB pro Bild` })}
    </div>
    ${h._meldungenHtml()}
    ${eintraegeHtml([...neu, ...bestand], h.ansicht, { id: 'bilder-preview-list', quadrat: true })}`;
}

const FINALE_LEER = {
  art: 'leer',
  key: 'leer:finale',
  typIcon: 'photo',
  name: 'Finales Still',
  metaHtml: 'Noch keine Datei',
  knopf: { aktion: 'finale-waehlen', label: 'Datei wählen' },
};

function gruppe(h, { schluessel, titel, punkt, badge = null, bilder, zuordnen = false, standardOffen, ziel = null, leer = null }) {
  const bestand = bilder.map(img => bestandEintrag(h, img, { zuordnen }));
  if (!bestand.length && !ziel && leer) bestand.push(leer);
  const neu = ziel ? h._queue.length : 0;
  return gruppeHtml({
    schluessel,
    titel,
    punkt,
    badge,
    zaehler: metaText(bilder.length ? anzahl(bilder.length, 'Bild', 'Bilder') : '', neu ? `${neu} neu` : ''),
    offen: h._gruppeOffen(schluessel, ziel ? true : standardOffen),
    inhalt: ziel ? zielInhalt(h, bestand, ziel) : eintraegeHtml(bestand, h.ansicht, { quadrat: true }),
  });
}

function rundenZeile(max, ziel) {
  if (max === 0) return '';
  if (ziel > max) return aktionsZeileHtml({ aktion: 'runde-zurueck', iconName: 'undo', text: `Doch in Feedbackschleife ${max} ablegen` });
  if (max >= MAX_VERSIONS) return '';
  return aktionsZeileHtml({ aktion: 'runde-starten', iconName: 'plus', text: `Feedbackschleife ${max + 1} starten` });
}

export function bilderTabInhaltHtml(h) {
  if (!h._initialized) return '<div class="ud-laden">Lade …</div>';
  const liste = h.ansicht === 'liste';
  const videoId = h.drawer.videoId;
  const eigene = h._existingImages.filter(i => videoId && i.video_id === videoId);
  const loops = eigene.filter(i => !i.is_final);
  const finals = eigene.filter(i => i.is_final);
  const max = Math.max(0, ...h._existingVersions);
  const ziel = h._ziel();
  const finaleOben = !!h.drawer.preselectFinal;
  const runden = new Set(loops.map(i => i.version_number || 1));
  if (!finaleOben) runden.add(ziel);

  const rundenHtml = [...runden].sort((a, b) => b - a).map(r => gruppe(h, {
    schluessel: `fs-${r}`,
    titel: `Feedbackschleife ${r}`,
    punkt: r >= max ? 'aktuell' : 'alt',
    badge: r === max ? { text: 'aktuell', ton: 'success' } : (r > max ? { text: 'neu', ton: 'info' } : null),
    bilder: loops.filter(i => (i.version_number || 1) === r),
    standardOffen: liste || r === max,
    ziel: !finaleOben && r === ziel ? `Feedbackschleife ${r}` : null,
  }));
  const finaleHtml = gruppe(h, {
    schluessel: 'finale', titel: 'Finale Version', punkt: 'finale', bilder: finals,
    standardOffen: true, ziel: finaleOben ? 'Finale Version' : null, leer: FINALE_LEER,
  });

  const fremd = h._existingImages.filter(i => !eigene.includes(i));
  const ohneVideo = fremd.filter(i => !i.video_id);
  const andere = fremd.filter(i => i.video_id);
  const rest = [
    ohneVideo.length ? gruppe(h, { schluessel: 'ohne', titel: 'Nicht zugeordnet', punkt: 'alt', bilder: ohneVideo, zuordnen: true, standardOffen: true }) : '',
    andere.length ? gruppe(h, { schluessel: 'andere', titel: 'Andere Videos', punkt: 'alt', bilder: andere, zuordnen: true, standardOffen: false }) : '',
  ];
  const gruppen = finaleOben ? [finaleHtml, ...rundenHtml] : [...rundenHtml, finaleHtml];
  return `${finaleOben ? '' : rundenZeile(max, ziel)}${gruppen.join('')}${rest.join('')}`;
}
