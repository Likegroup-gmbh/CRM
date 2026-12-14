// mediaIdentity
// Reine Funktionen (kein DOM, kein State), die ein Medium des Players
// identifizieren: Format-Risiko, Content-Key fuers Blob-Caching, Lookup fuer
// die Stream-URL-Aufloesung und ein menschenlesbares Label.
// Einzige Quelle fuer diese Regeln - Lightbox, View und Prefetcher nutzen sie.

import { getAssetDisplayLabel } from '../../VideoUploadUtils.js';

// Container-Formate, die haeufig nicht abspielbar sind (v. a. .mov) -> kein
// Blob-Caching/Pooling (laufen ohnehin ueber den Download-Fallback).
const RISKY_VIDEO_EXT = /\.(mov|avi|mkv|m4v)(?:\?|#|$)/i;

/** True, wenn Pfad/URL ein riskantes Containerformat hat. */
export function isRiskyFormat(path) {
  return RISKY_VIDEO_EXT.test(path || '');
}

/** Direkt am Video haengende URL (Legacy-Felder), falls kein Asset existiert. */
export function videoFallbackUrl(video) {
  return video?.file_url || video?.link_content || video?.asset_url || null;
}

// Tabellen-Typ fuer ablage-link; der Medien-Player nennt Stills 'bild'.
const ABLAGE_TYP = { video: 'video', story: 'story', still: 'still', bild: 'still', roh: 'roh' };

/**
 * Lookup fuer resolveStreamUrl/prefetchStreamUrl. typ, id, ablage und etag braucht nur
 * SharePoint (ablage-link); Altbestand ist der gespeicherte Link (file_url).
 * @param {object|null} asset
 * @param {'video'|'story'|'still'|'bild'|'roh'|null} [type]
 * @param {string|null} [fallbackUrl] - greift nur, wenn das Asset keine file_url hat
 */
export function lookupFor(asset, type = null, fallbackUrl = null) {
  return {
    file_path: asset?.file_path || null,
    file_url: asset?.file_url || fallbackUrl || null,
    typ: ABLAGE_TYP[type] || null,
    id: asset?.id || null,
    ablage: asset?.ablage || null,
    etag: asset?.etag || null,
  };
}

/** Pfad/URL eines Lookups (fuer Format-Pruefung), '' wenn leer. */
export function lookupPath(lookup) {
  return lookup?.file_path || lookup?.file_url || '';
}

/**
 * Stabiler Content-Key fuers Blob-Caching: `{typ}:{id}:{created_at}`.
 * created_at aendert sich bei Upload UND Replace (gleiche id) -> kein Stale.
 * Storys fallen zusaetzlich auf file_size zurueck.
 * @param {'video'|'story'|'bild'} type
 * @param {object|null} asset
 * @returns {string|null} null -> Caching ueberspringen
 */
export function cacheKeyFor(type, asset) {
  if (!asset?.id) return null;
  if (type === 'story') return `story:${asset.id}:${asset.created_at || asset.file_size || ''}`;
  return `${type}:${asset.id}:${asset.created_at || ''}`;
}

/**
 * Kurzer, menschenlesbarer Name eines Items (Titel + Konsolen-Log).
 * @param {object} item - { type, video, slot, image }
 * @param {object|null} [stillAsset] - aktuell gewaehltes Still (nur fuer 'bild')
 */
export function itemLabel(item, stillAsset = null) {
  if (!item) return 'Medium';
  if (item.type === 'video') return item.video?.video_name || item.video?.thema || 'Video';
  if (item.type === 'story') {
    return item.slot?.slot_name || `Story ${item.slot?.slot_index || ''}`.trim();
  }
  return getAssetDisplayLabel(stillAsset || item.image) || 'Still';
}

/**
 * Optionstexte eines Varianten-Selects in Listenreihenfolge. Ein eigener
 * variant_name bleibt; ohne Namen "Variante N" nach Position (neue Dateien einer
 * Feedbackschleife haben keinen). Doppelte Namen (z. B. zwei finale 9:16)
 * bekommen ein Zaehlsuffix, damit jede Option unterscheidbar ist.
 * @param {Array<{variant_name?: string|null}>} assets
 * @param {string} [fallback]
 * @returns {string[]}
 */
export function variantLabels(assets, fallback = 'Variante') {
  const names = (assets || []).map(a => String(a?.variant_name || '').trim());
  const total = new Map();
  names.forEach(n => n && total.set(n, (total.get(n) || 0) + 1));
  const seen = new Map();
  return names.map((n, i) => {
    if (!n) return `${fallback} ${i + 1}`;
    if (total.get(n) < 2) return n;
    const nr = (seen.get(n) || 0) + 1;
    seen.set(n, nr);
    return `${n} (${nr})`;
  });
}
