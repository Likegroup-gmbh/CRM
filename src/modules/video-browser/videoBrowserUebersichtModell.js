// videoBrowserUebersichtModell.js
// Übersicht im Videos-Tab (vierte Darstellung): je Creator seine Kooperationsvideos mit Content-Format,
// Fassung, Status, Freigabe und letzter Anmerkung, dazu der Fortschritt "gebucht · geliefert · freigegeben".
// Reine Funktionen auf dem Baum (videoBrowserTree.buildTree) und den Zusatzfeldern der Videos
// (`raw.videoExtras`, VideoBrowserAdapter). Kein DOM, kein Supabase.

import { FINAL_ID } from './videoBrowserFormat.js';
import { creatorKey, istHochgeladen } from './videoBrowserShowcaseLogic.js';
import { currentFolderOf } from './videoBrowserTree.js';
import { sucheBegriffe, trifft, koopText, rowText } from './videoBrowserSuche.js';
import { SICHTUNG_STATUS, sichtungsDateien } from './videoBrowserSichtung.js';

const AUSSTEHEND_STATUS = { key: 'ausstehend', label: 'Noch keine Fassung', tone: 'inactive' };
const LINK_STATUS = { key: 'link', label: 'Per SharePoint-Link', tone: 'info' };

/** Fassung eines Videos: "Final" mit Formaten, sonst die jüngste Feedbackschleife mit Dateien ("V2"). */
export function fassungVon(row) {
  const folders = row?.folders || [];
  const final = folders.find(f => f.id === FINAL_ID && f.items.length);
  if (final) {
    const formate = [...new Set(final.items.filter(i => i.type !== 'still').map(i => i.ratio).filter(Boolean))];
    return { final: true, version: null, label: 'Final', formate };
  }
  const loops = folders.filter(f => f.kind === 'schleife' && f.items.length);
  if (!loops.length) return null;
  const version = loops[loops.length - 1].number;
  return { final: false, version, label: `V${version}`, formate: [] };
}

/** Jüngste Anmerkung (Kommentare sind aufsteigend sortiert, siehe normalizeComments). */
export function letzteAnmerkung(row) {
  const list = row?.comments || [];
  return list.length ? list[list.length - 1] : null;
}

/** Datei, auf die sich eine Anmerkung bezieht: die eigene Datei, sonst die erste Datei ihrer Runde. */
export function anmerkungZiel(row, anmerkung) {
  if (!row || !anmerkung) return null;
  const schleifen = (row.folders || []).filter(f => f.kind === 'schleife' && f.items.length);
  for (const f of schleifen) {
    const item = anmerkung.assetId ? f.items.find(i => i.id === anmerkung.assetId) : null;
    if (item) return { folderId: f.id, itemId: item.id };
  }
  const runde = schleifen.find(f => f.number === anmerkung.runde) || schleifen[schleifen.length - 1];
  return runde ? { folderId: runde.id, itemId: runde.items[0]?.id || null } : null;
}

/**
 * Die Datei, die "dieses Video" ist, wenn man es teilt oder einzeln lädt: das erste finale Video
 * (9:16 zuerst), sonst die erste Videodatei der jüngsten Feedbackschleife.
 */
export function hauptDatei(row) {
  const folder = currentFolderOf(row);
  if (!folder) return null;
  return folder.items.find(i => i.type === 'video') || folder.items[0] || null;
}

const hatLink = (extra) => !!extra?.sharepoint_link;

/** Eine Zeile der Übersicht. `extra` = Zusatzfelder aus kooperation_videos (content_art, freigabe, SharePoint-Link). */
export function uebersichtZeile(koop, row, extra = null) {
  const hochgeladen = istHochgeladen(row);
  const link = hatLink(extra);
  const sichtung = sichtungsDateien(row);
  let status = sichtung.length ? SICHTUNG_STATUS : row.status || null;
  if (!status) status = !hochgeladen && link ? LINK_STATUS : AUSSTEHEND_STATUS;
  return {
    id: row.id,
    koop,
    row,
    label: row.label,
    titel: row.title || '',
    contentArt: extra?.content_art || null,
    fassung: fassungVon(row),
    status,
    sichtung,
    freigabe: !!extra?.freigabe,
    anmerkung: letzteAnmerkung(row),
    datei: hauptDatei(row),
    sharepointLink: link ? extra.sharepoint_link : null,
    sharepointAufgeloest: !!extra?.sharepoint_item_id,
    geliefert: hochgeladen || link
  };
}

/** Fortschritt eines Creators über alle seine Zeilen. */
export function fortschrittVon(zeilen) {
  return {
    gebucht: zeilen.length,
    geliefert: zeilen.filter(z => z.geliefert).length,
    freigegeben: zeilen.filter(z => z.freigabe).length
  };
}

/**
 * Gruppen je Creator (mehrere Kooperationen desselben Creators stehen zusammen), Reihenfolge wie im Baum.
 * Mit `suche` bleiben Creator, deren Name passt (alle Zeilen), oder die passenden Zeilen.
 * @param {{ kooperationen: object[] }} tree
 * @param {Map<string, object>} extras je Video-ID
 * @returns {Array<{ id: string, name: string, koop: object, koops: object[], zeilen: object[], fortschritt: object }>}
 */
export function buildUebersicht(tree, extras = new Map(), { suche = '', catalog = [] } = {}) {
  const begriffe = sucheBegriffe(suche);
  const gruppen = new Map();
  for (const koop of tree?.kooperationen || []) {
    const key = creatorKey(koop);
    if (!gruppen.has(key)) gruppen.set(key, { id: key, name: koop.name, koop, koops: [], zeilen: [] });
    const g = gruppen.get(key);
    g.koops.push(koop);
    for (const row of koop.rows || []) g.zeilen.push(uebersichtZeile(koop, row, extras.get(row.id)));
  }
  const out = [];
  for (const g of gruppen.values()) {
    const fortschritt = fortschrittVon(g.zeilen);
    let zeilen = g.zeilen;
    if (begriffe.length && !g.koops.some(k => trifft(koopText(k), begriffe))) {
      zeilen = zeilen.filter(z => trifft(rowText(z.row, catalog), begriffe));
      if (!zeilen.length) continue;
    }
    out.push({ ...g, zeilen, fortschritt });
  }
  return out;
}

/** Summe über alle Gruppen (Leiste über der Tabelle). */
export function gesamtFortschritt(gruppen) {
  return gruppen.reduce((sum, g) => ({
    gebucht: sum.gebucht + g.fortschritt.gebucht,
    geliefert: sum.geliefert + g.fortschritt.geliefert,
    freigegeben: sum.freigegeben + g.fortschritt.freigegeben
  }), { gebucht: 0, geliefert: 0, freigegeben: 0 });
}

/**
 * Dateien fürs ZIP: je Video alle finalen Dateien, ohne Finale die jüngste Feedbackschleife.
 * @returns {Array<{ koop: object, row: object, item: object }>}
 */
export function zipEintraege(zeilen) {
  const out = [];
  for (const z of zeilen) {
    for (const item of zipItems(z.row)) out.push({ koop: z.koop, row: z.row, item });
  }
  return out;
}

const zipItems = (row) => (currentFolderOf(row)?.items || []).filter(i => i.asset?.file_path || i.asset?.file_url);

/** Videos ohne eigene Datei, aber mit aufgelöstem SharePoint-Link: deren Dateien nennt der Server erst beim ZIP. */
export function zipFremdZeilen(zeilen) {
  return zeilen.filter(z => z.sharepointAufgeloest && !zipItems(z.row).length);
}
