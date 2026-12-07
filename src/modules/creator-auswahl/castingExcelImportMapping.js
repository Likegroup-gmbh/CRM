// castingExcelImportMapping.js
// Zeilen einer Excel- oder CSV-Datei auf neue Casting-Eintraege abbilden. Ohne DOM
// und ohne Datenbank: Kopfzeile erkennen, Links pruefen wie der Quick-Add,
// Dubletten gegen die Liste und innerhalb der Datei aussortieren.

import { findeQuickAddDuplikat, leseQuickAddLink } from './CastingDetailQuickAdd.js';
import { parseCompactNumber } from '../../core/format/compactNumber.js';

/** Spaltenkoepfe je Feld, kleingeschrieben und ohne Satzzeichen am Ende */
export const KOPF_ALIASE = Object.freeze({
  name: ['name', 'creator', 'creator name', 'creatorname', 'vor- und nachname', 'influencer'],
  link_instagram: ['instagram', 'instagram link', 'link instagram', 'instagram-link', 'instagram url', 'insta', 'ig', 'ig link'],
  link_tiktok: ['tiktok', 'tiktok link', 'link tiktok', 'tiktok-link', 'tiktok url', 'tt', 'tt link'],
  link: ['link', 'profil', 'profil-link', 'profillink', 'url', 'plattform', 'social'],
  email: ['mail', 'e-mail', 'email', 'e-mail-adresse', 'mailadresse'],
  wohnort: ['location', 'wohnort', 'stadt', 'ort', 'standort'],
  notiz: ['warum passend', 'notiz', 'kurzbeschreibung', 'beschreibung', 'kommentar'],
  follower: ['follower', 'followers', 'follower instagram', 'reichweite']
});

/** Spalten der Vorlage, in dieser Reihenfolge */
export const VORLAGE_KOPF = Object.freeze(['Name', 'Instagram', 'TikTok', 'Mail', 'Location', 'Warum passend?', 'Follower']);

export const MAX_IMPORT_ZEILEN = 500;

function normalisiereKopf(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[?:!.*]+$/g, '')
    .trim();
}

/**
 * Kopfzeile -> { feld: spaltenIndex }. Die erste passende Spalte gewinnt.
 * @param {Array} kopfzeile
 */
export function ordneSpalten(kopfzeile) {
  const spalten = {};
  (kopfzeile || []).forEach((zelle, index) => {
    const kopf = normalisiereKopf(zelle);
    if (!kopf) return;
    for (const [feld, aliase] of Object.entries(KOPF_ALIASE)) {
      if (spalten[feld] == null && aliase.includes(kopf)) {
        spalten[feld] = index;
        break;
      }
    }
  });
  return spalten;
}

function zelle(zeile, index) {
  if (index == null) return '';
  return String(zeile?.[index] ?? '').trim();
}

function leseLinks(zeile, spalten, optionen) {
  const roh = [zelle(zeile, spalten.link_instagram), zelle(zeile, spalten.link_tiktok), zelle(zeile, spalten.link)]
    .filter(Boolean);
  const links = {};
  let fehler = null;
  for (const text of roh) {
    const link = leseQuickAddLink(text, optionen);
    if (link.error) fehler = fehler || link.error;
    else if (!links[link.field]) links[link.field] = link;
  }
  return { links: Object.values(links), fehler };
}

/**
 * Eine Datenzeile -> { eintrag, links } oder { leer } / { fehler }.
 * Eintrag sind die Felder fuer leererCastingEintrag.
 */
export function zeileZuEintrag(zeile, spalten, optionen = {}) {
  const name = zelle(zeile, spalten.name);
  const { links, fehler } = leseLinks(zeile, spalten, optionen);
  if (!name && !links.length) return fehler ? { fehler } : { leer: true };

  const eintrag = {};
  if (name) eintrag.name = name;
  links.forEach(link => { eintrag[link.field] = link.value; });

  const email = zelle(zeile, spalten.email);
  if (email.includes('@')) eintrag.email = email;
  const wohnort = zelle(zeile, spalten.wohnort);
  if (wohnort) eintrag.wohnort = wohnort;
  const notiz = zelle(zeile, spalten.notiz);
  if (notiz) eintrag.notiz = notiz;

  const follower = parseCompactNumber(zelle(zeile, spalten.follower));
  if (follower != null) {
    const nurTiktok = links.length === 1 && links[0].platform === 'tiktok';
    eintrag[nurTiktok ? 'follower_tiktok' : 'follower_instagram'] = follower;
  }
  return { eintrag, links };
}

/**
 * Ganze Tabelle (erste Zeile = Kopf) -> neue Eintraege und Zaehler.
 * @param {Array<Array>} tabelle
 * @param {Object[]} vorhandeneItems Eintraege der Liste
 * @param {{instagram?: boolean, tiktok?: boolean}} optionen wie beim Quick-Add
 */
export function bereiteImportVor(tabelle, vorhandeneItems, optionen = {}) {
  const [kopf, ...zeilen] = tabelle || [];
  const spalten = ordneSpalten(kopf);
  const hatSpalte = ['name', 'link_instagram', 'link_tiktok', 'link'].some(f => spalten[f] != null);
  if (!hatSpalte) {
    return { neu: [], dubletten: 0, ungueltig: 0, abgeschnitten: 0, fehler: 'Keine Spalte Name, Instagram oder TikTok gefunden' };
  }

  const genommen = [];
  const neu = [];
  let dubletten = 0;
  let ungueltig = 0;
  const datenzeilen = zeilen.slice(0, MAX_IMPORT_ZEILEN);

  for (const zeile of datenzeilen) {
    const ergebnis = zeileZuEintrag(zeile, spalten, optionen);
    if (ergebnis.leer) continue;
    if (ergebnis.fehler) {
      ungueltig += 1;
      continue;
    }
    const vergleich = [...(vorhandeneItems || []), ...genommen];
    const doppelt = ergebnis.links.some(link => findeQuickAddDuplikat(vergleich, link));
    if (doppelt) {
      dubletten += 1;
      continue;
    }
    genommen.push(ergebnis.eintrag);
    neu.push(ergebnis.eintrag);
  }

  return {
    neu,
    dubletten,
    ungueltig,
    abgeschnitten: Math.max(0, zeilen.length - datenzeilen.length),
    fehler: null
  };
}

/** Toast-Text zum Ergebnis */
export function importZusammenfassung({ angelegt, dubletten, ungueltig, abgeschnitten }) {
  const teile = [angelegt === 1 ? '1 Creator hinzugefügt' : `${angelegt} Creator hinzugefügt`];
  if (dubletten) teile.push(`${dubletten} schon in der Liste`);
  if (ungueltig) teile.push(`${ungueltig} ohne gültigen Profil-Link`);
  if (abgeschnitten) teile.push(`${abgeschnitten} über dem Limit von ${MAX_IMPORT_ZEILEN} Zeilen`);
  return teile.join(', ');
}
