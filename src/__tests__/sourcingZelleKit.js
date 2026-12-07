// Test-Helfer fuer die Casting-Zeile: rendert eine Zeile und liefert die Zelle.
// Die alten Plattform-Schluessel (cp-col-follower-ig, cp-col-preis-tt-video ...)
// stehen weiter in hidden_columns. Der Helfer gibt fuer sie den Inhalt der
// passenden Formatzeile zurueck (Reels, Stories, Videos) bzw. bei Follower,
// Engagement und Link den Plattformblock.
// Die abgeschalteten Plattformspalten (Preis 12/30 aus dem TKP, Gesamtpreis,
// Reichweite Story) rendert er mit formatZeilen: false, so bleibt ihr Code geprueft.

import { renderItemRow } from '../modules/creator-auswahl/castingItemRow.js';

const FORMATZEILE = {
  'cp-col-link-ig': ['cp-col-plattform', 'instagram'],
  'cp-col-link-tt': ['cp-col-plattform', 'tiktok'],
  'cp-col-follower-ig': ['cp-col-follower', 'instagram'],
  'cp-col-follower-tt': ['cp-col-follower', 'tiktok'],
  'cp-col-engagement-ig': ['cp-col-engagement', 'instagram'],
  'cp-col-engagement-tt': ['cp-col-engagement', 'tiktok'],
  'cp-col-views-ig-12': ['cp-col-views-12', 'instagram', 'ig_reel'],
  'cp-col-views-tt-12': ['cp-col-views-12', 'tiktok', 'tt_video'],
  'cp-col-views-ig-30': ['cp-col-views-30', 'instagram', 'ig_reel'],
  'cp-col-views-tt-30': ['cp-col-views-30', 'tiktok', 'tt_video'],
  'cp-col-preis-reels': ['cp-col-preis-stueck', 'instagram', 'ig_reel'],
  'cp-col-preis-story': ['cp-col-preis-stueck', 'instagram', 'ig_story'],
  'cp-col-preis-tt-video': ['cp-col-preis-stueck', 'tiktok', 'tt_video'],
  'cp-col-preis-tt-story': ['cp-col-preis-stueck', 'tiktok', 'tt_story']
};

const ALTE_PLATTFORMZEILE = {
  'cp-col-cpm-ig-12': ['cp-col-cpm-12', 'instagram'],
  'cp-col-cpm-tt-12': ['cp-col-cpm-12', 'tiktok'],
  'cp-col-cpm-ig-30': ['cp-col-cpm-30', 'instagram'],
  'cp-col-cpm-tt-30': ['cp-col-cpm-30', 'tiktok'],
  'cp-col-pricing-ig': ['cp-col-pricing', 'instagram'],
  'cp-col-pricing-tt': ['cp-col-pricing', 'tiktok']
};

const ALTE_SPALTEN = new Set([
  'cp-col-link', 'cp-col-cpm-12', 'cp-col-cpm-30', 'cp-col-preis-video',
  'cp-col-reichweite-story', 'cp-col-story-preis', 'cp-col-pricing'
]);

export function renderZeile(ctx = {}, item = {}) {
  const html = renderItemRow({ isKunde: false, hiddenColumns: [], ...ctx }, { id: 'i1', ...item }, 0);
  return new DOMParser().parseFromString(`<table><tbody>${html}</tbody></table>`, 'text/html');
}

/** Zeile mit den Plattformzeilen von vor den Formatzeilen */
export function renderAlteZeile(ctx = {}, item = {}) {
  return renderZeile({ ...ctx, formatZeilen: false }, item);
}

function inhalt(td, plattform, format) {
  const zeile = format
    ? td?.querySelector(`.plattform-zeile[data-plattform="${plattform}"][data-format="${format}"]`)
    : td?.querySelector(`.plattform-zeile[data-plattform="${plattform}"]`);
  return zeile?.querySelector('.plattform-zeile__inhalt') ?? null;
}

/** Zelle einer Spalte, bei Plattform-Schluesseln der Inhalt der Format- bzw. Plattformzeile */
export function renderCell(columnClass, item, ctx = {}) {
  const alt = ALTE_PLATTFORMZEILE[columnClass];
  if (alt) return inhalt(renderAlteZeile(ctx, item).querySelector(`td.${alt[0]}`), alt[1]);
  if (ALTE_SPALTEN.has(columnClass)) return renderAlteZeile(ctx, item).querySelector(`td.${columnClass}`);

  const doc = renderZeile(ctx, item);
  const ziel = FORMATZEILE[columnClass];
  if (!ziel) return doc.querySelector(`td.${columnClass}`);
  return inhalt(doc.querySelector(`td.${ziel[0]}`), ziel[1], ziel[2]);
}
