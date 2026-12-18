// sourcingSpaltenSichtbarkeit.js
// Migration gespeicherter hidden_columns, Kunden-Sichtbarkeit, Spaltenzahl und Sticky-Offsets

import {
  BASIS_ZEILEN,
  DEAKTIVIERTE_SPALTEN,
  PLATTFORM_ZEILEN,
  SOURCING_SPALTEN,
  TIKTOK_ABRUF_ZEILEN,
  TIKTOK_SPALTEN
} from './sourcingSpaltenKatalog.js';
import { PROFIL_PLATTFORMEN } from './sourcingProfilPlattformen.js';
import { formatSpalteHatZeilen, istFormatSpalte } from './castingFormate.js';
import { istSichtbar } from '../../core/table/spaltenSichtbarkeit.js';

/** Spalten, die es in der Tabelle nicht mehr gibt, aber noch in hidden_columns stehen koennen */
const ENTFERNTE_SPALTEN = [
  'cp-col-cpm-ig', 'cp-col-cpm-tt',
  // Die manuellen Reichweite-Spalten sind entfallen: die Views stehen jetzt
  // direkt in den Preis-Zellen.
  'cp-col-reichweite-ig', 'cp-col-reichweite-tt',
  // Der getrimmte Schnitt ("Preis Ø Reels") ist durch die beiden
  // Ausreisser-bereinigten Spalten ersetzt.
  'cp-col-cpm-ig-trimmed',
  // Die "o. A."-Spalten sind weg: die Preise 8/30 Reels sind seither selbst bereinigt,
  // eine ungefilterte Variante gibt es nicht mehr.
  'cp-col-cpm-ig-8-clean', 'cp-col-cpm-ig-30-clean',
  // Angefragt und Rueckmeldung waren Checkbox-Spalten, ihre Information steckt
  // jetzt in den Status-Optionen "Angefragt" und "In Verhandlung".
  'cp-col-anfragen', 'cp-col-check',
  // Der eigene Gesamtpreis im Instagram-Block ist entfallen; den Gesamtpreis
  // fuehrt jetzt die frueher "Tatsächlicher Preis" genannte Spalte cp-col-pricing.
  'cp-col-gesamtpreis',
  // Das Profilbild steht jetzt in der Namenszelle und ist nicht mehr ausblendbar.
  'cp-col-bild',
  // Telefon, Nutzungsrechte, Reichweitengarantie und Matching sind keine
  // Standardspalten mehr (bei Bedarf als eigene Spalten anlegbar).
  'cp-col-matching', 'cp-col-telefon', 'cp-col-nutzungsrechte', 'cp-col-reichweite-garantie'
];

/** Die fuenf Status-Checkbox-Spalten, die zur Select-Spalte cp-col-status wurden */
const ALTE_STATUS_SPALTEN = ['cp-col-onhold', 'cp-col-buchen', 'cp-col-prio1', 'cp-col-prio2', 'cp-col-absagen'];

/** Keys aus der Zeit des 8er-Fensters, das kurze Fenster hat jetzt 12 Videos (ADR 0084) */
const ACHTER_KEYS = {
  'cp-col-cpm-8': 'cp-col-cpm-12',
  'cp-col-cpm-ig-8': 'cp-col-cpm-ig-12',
  'cp-col-cpm-tt-8': 'cp-col-cpm-tt-12'
};

/** Preis-Key -> Views-Key desselben Fensters. Views starten so versteckt wie ihr Preis. */
const VIEWS_ZUM_PREIS = {
  'cp-col-cpm-12': 'cp-col-views-12',
  'cp-col-cpm-30': 'cp-col-views-30',
  'cp-col-cpm-ig-12': 'cp-col-views-ig-12',
  'cp-col-cpm-ig-30': 'cp-col-views-ig-30',
  'cp-col-cpm-tt-12': 'cp-col-views-tt-12',
  'cp-col-cpm-tt-30': 'cp-col-views-tt-30'
};

/**
 * Stand vor der Views-Aufteilung: 8er-Keys umbenennen, die neuen Views-Spalten folgen
 * dem Preis. Greift nur, solange noch 8er-Keys gespeichert sind - danach darf jemand
 * die Views bewusst ohne den Preis einblenden.
 */
function migriereAchterFenster(cols) {
  if (!cols.some(c => ACHTER_KEYS[c])) return cols;
  const umbenannt = cols.map(c => ACHTER_KEYS[c] || c);
  const views = umbenannt.map(c => VIEWS_ZUM_PREIS[c]).filter(Boolean);
  return [...umbenannt, ...views];
}

/**
 * Bringt gespeicherte hidden_columns auf den aktuellen Spaltenstand:
 * - die frueher kombinierte Links-Spalte wurde in IG und TT aufgeteilt
 * - Engagement, Views und Preis 12/30 bekamen TikTok-Zeilen (folgen der TikTok-Link-Zeile)
 * - das kurze Preisfenster hat 12 statt 8 Videos, Views stehen in eigenen Spalten
 * - die fuenf Status-Checkboxen wurden zur Select-Spalte cp-col-status
 *   (nur wenn vorher alle fuenf versteckt waren, bleibt der Status versteckt)
 * - die manuellen CPM-Spalten gibt es nicht mehr
 */
export function migrateHiddenColumns(hiddenColumns) {
  let cols = migriereAchterFenster(Array.isArray(hiddenColumns) ? [...hiddenColumns] : []);

  if (cols.includes('cp-col-links')) {
    cols = cols
      .filter(c => c !== 'cp-col-links')
      .concat('cp-col-link-ig', 'cp-col-link-tt');
  }

  // Engagement, Views, Preis 12/30 und Gesamtpreis haben Plattformzeilen. Listen ohne
  // TikTok (Link-Zeile versteckt) bekaemen sonst leere TikTok-Zeilen, Listen ohne
  // Instagram leere Engagement- und Gesamtpreis-Zeilen (Reels/Story steuert das Preset).
  if (cols.includes('cp-col-link-tt')) cols.push(...TIKTOK_ABRUF_ZEILEN, 'cp-col-pricing-tt');
  if (cols.includes('cp-col-link-ig')) cols.push('cp-col-engagement-ig', 'cp-col-pricing-ig');

  const alleStatusVersteckt = ALTE_STATUS_SPALTEN.every(c => cols.includes(c));
  if (alleStatusVersteckt) cols.push('cp-col-status');

  cols = cols.filter(c => !ALTE_STATUS_SPALTEN.includes(c) && !ENTFERNTE_SPALTEN.includes(c));

  return [...new Set(cols)];
}

/**
 * Patch für die gespeicherte (rohe) Liste. Steht dort noch Altbestand, schreibt
 * derselbe Patch die Migration mit, sonst würde migrateHiddenColumns den Schalter
 * beim nächsten Laden wieder überstimmen (z. B. cp-col-links -> cp-col-link-ig).
 */
export function castingSichtbarkeitsPatch(roh, patch) {
  const bisher = Array.isArray(roh) ? roh : [];
  const migriert = migrateHiddenColumns(bisher);
  const betroffen = new Set(patch.entfernen);
  const weg = bisher.filter(key => !migriert.includes(key));
  const dazu = migriert.filter(key => !bisher.includes(key) && !betroffen.has(key));
  if (!weg.length && !dazu.length) return patch;
  return {
    entfernen: [...new Set([...weg, ...patch.entfernen])],
    hinzufuegen: [...dazu, ...patch.hinzufuegen]
  };
}

/** Plattformen, fuer die mindestens ein Eintrag einen Link hat ('instagram', 'tiktok') */
export function plattformenDerEintraege(items) {
  return Object.values(PROFIL_PLATTFORMEN)
    .filter(p => (items || []).some(item => item?.[p.linkFeld]))
    .map(p => p.plattform);
}

/**
 * Sichtbarkeit fuer die Tabelle: hidden_columns der Liste, aber ohne die Basiszeilen der
 * Plattformen, fuer die Eintraege Links haben. Ein TikTok-Creator in einer UGC-Liste zeigt so
 * Link, Follower und Engagement, ohne dass jemand das Preset aendert.
 */
export function mitPlattformenDerEintraege(hiddenColumns, items) {
  const frei = new Set(plattformenDerEintraege(items).flatMap(p => BASIS_ZEILEN[p]));
  return (hiddenColumns || []).filter(key => !frei.has(key));
}

/**
 * Casting-Spalten ohne Eintrag sind sichtbar, die Presets schreiben ausgeblendete Spalten
 * beim Anlegen. Nur für neue Spalten erweitern (SpaltenStandardsEingefroren.test.js).
 */
export const STANDARD_VERSTECKT_BEIM_LESEN = new Set();

/** Spalten mit internen Daten, die Kunden und Gaeste nie sehen duerfen */
const NUR_INTERN = ['cp-col-vk', 'cp-col-mail', 'cp-col-preis-stueck', 'cp-col-einladung', 'cp-col-angebot-intern'];

export function isColumnVisibleForCustomer(columnClass, isKunde, hiddenColumns) {
  if (DEAKTIVIERTE_SPALTEN.includes(columnClass) || ENTFERNTE_SPALTEN.includes(columnClass)) {
    return false;
  }

  if (columnClass === 'cp-col-name' || columnClass === 'cp-col-actions' || columnClass === 'cp-col-drag') {
    return true;
  }

  if (isKunde && NUR_INTERN.includes(columnClass)) return false;

  if (!istSichtbar(hiddenColumns, columnClass, !STANDARD_VERSTECKT_BEIM_LESEN.has(columnClass))) return false;

  // Formatspalte: sichtbar, solange die Liste ein Format mit Wert in dieser Spalte zeigt
  if (istFormatSpalte(columnClass)) return formatSpalteHatZeilen(columnClass, hiddenColumns);

  // Gemeinsame Spalte: sichtbar, solange mindestens eine Plattformzeile da ist
  const zeilen = PLATTFORM_ZEILEN[columnClass];
  if (zeilen && zeilen.every(zeile => hiddenColumns.includes(zeile.key))) return false;

  return true;
}

const sichtbarkeitJeKontext = new WeakMap();

/** isColumnVisibleForCustomer, je Spalte einmal pro Render-Kontext berechnet. */
export function spaltenSichtbarkeit(ctx) {
  let vis = sichtbarkeitJeKontext.get(ctx);
  if (vis) return vis;
  const bekannt = new Map();
  vis = (col) => {
    if (!bekannt.has(col)) bekannt.set(col, isColumnVisibleForCustomer(col, ctx.isKunde, ctx.hiddenColumns));
    return bekannt.get(col);
  };
  sichtbarkeitJeKontext.set(ctx, vis);
  return vis;
}

/**
 * Plattformzeilen einer gemeinsamen Spalte, die in dieser Liste sichtbar sind
 * (Instagram vor TikTok). Die Zeilen-Schluessel stehen in hidden_columns und
 * kommen aus den Presets der Liste.
 */
export function sichtbarePlattformZeilen(columnClass, hiddenColumns) {
  const hidden = hiddenColumns || [];
  return (PLATTFORM_ZEILEN[columnClass] || []).filter(zeile => !hidden.includes(zeile.key));
}

/**
 * Hat die Liste TikTok? Dann bekommt jede gestapelte Zelle immer beide Zeilen,
 * auch die reinen Instagram-Spalten, damit die Hoehen zueinander passen.
 */
export function listeZeigtTiktok(hiddenColumns) {
  const hidden = hiddenColumns || [];
  return TIKTOK_SPALTEN.some(key => !hidden.includes(key));
}

export function getVisibleColumnCount(isKunde, hiddenColumns, { canEdit = true, hasActions = true, hasFreigabe = false } = {}) {
  let count = 0;
  for (const col of SOURCING_SPALTEN) {
    if (col === 'cp-col-drag' && (isKunde || !canEdit)) continue;
    if (col === 'cp-col-actions' && (isKunde || !hasActions)) continue;
    if (isColumnVisibleForCustomer(col, isKunde, hiddenColumns)) count++;
  }
  // Freigabe steht nicht im Katalog: fest rechts, nie ausblendbar, nur intern
  if (hasFreigabe && !isKunde) count++;
  return count;
}

/**
 * Die linken Spalten bleiben beim Querscrollen stehen: Drag (nur intern mit
 * edit-Recht, ein view-only Interner wie der Investor hat sie nicht) und der
 * Name mit Profilbild. Die left-Offsets leitet das CSS aus den Klassen ab,
 * siehe .creator-pool-table .col-sticky-* in tables.css.
 */
export function getStickyClasses(ctx) {
  const hasDrag = !ctx.isKunde && (ctx.canEdit ?? true);
  return { name: `col-sticky-${hasDrag ? 2 : 1}` };
}
