// creatorAuswahlInstagram.js
// Instagram-Abruf fuer Casting-Zeile und Vorschau (netlify/functions/sourcing-instagram-stats.js).
// Pool und Meta antworten sofort. Ist das Meta-Kontingent voll, startet die Function den
// Instagram-Scraper bei Apify und antwortet mit fertig: false; dann wird der Stand abgefragt,
// bis der Lauf fertig ist (bis zu einer Minute).

import { laufBisFertig, postFunction } from '../../core/tiktok/apifyLauf.js';

export const IG_STATS_ENDPOINT = '/.netlify/functions/sourcing-instagram-stats';
const MAX_MS = 4 * 60 * 1000;
const WARTE_TEXT = 'Meta-Limit erreicht – Instagram-Scraper läuft, das dauert bis zu einer Minute';

const warteToast = () => window.toastSystem?.show(WARTE_TEXT, 'info');

/** HTTP-Fehler der Function in die Form, die Casting und Drawer kennen. */
function alsFehler(err, metaUsage) {
  const error = new Error(err.daten?.error || 'Instagram-Abruf fehlgeschlagen');
  error.retryable = err.status === 429;
  error.hint = err.daten?.hint || null;
  error.metaUsage = err.daten?.meta_usage || metaUsage;
  return error;
}

/**
 * Erste Anfrage, bei laufendem Apify-Lauf weiter abfragen. meta_usage kommt mit der ersten
 * Antwort (die Stand-Abfragen fragen Meta nicht) und wird ans Ergebnis gehaengt.
 */
async function abrufen(startBody, ziel, { beimWarten, pauseMs }) {
  const post = (body) => postFunction(IG_STATS_ENDPOINT, body);
  let metaUsage = null;
  let wartet = false;
  try {
    const antwort = await laufBisFertig(post, startBody, {
      istFertig: (a) => a?.fertig !== false,
      standBody: (a) => ({ aktion: 'apify-stand', runs: a.runs, ...ziel }),
      onStand: (a) => {
        metaUsage = a?.meta_usage || metaUsage;
        if (wartet || a?.fertig !== false) return;
        wartet = true;
        beimWarten?.();
      },
      pauseMs,
      maxMs: MAX_MS,
      zeitText: 'Der Instagram-Scraper dauert ungewöhnlich lange, bitte später erneut versuchen',
    });
    return { ...antwort, meta_usage: antwort.meta_usage || metaUsage };
  } catch (err) {
    // Kein HTTP-Fehler (tote Session, Zeitlimit): unveraendert weiter
    if (err.status === undefined) throw err;
    throw alsFehler(err, metaUsage);
  }
}

/**
 * Instagram-Profil, Follower und CPM-Werte fuer eine Zeile abrufen.
 * Die Netlify Function schreibt direkt in creator_auswahl_items und
 * liefert das aktualisierte Item zurueck.
 *
 * Ohne force wird der Creator-Pool (sourcing_creator) bevorzugt: kennt er
 * den Handle schon, kommen die Werte von dort und Meta bleibt verschont.
 * @returns {Promise<{ item: object, source: 'pool'|'meta'|'apify', poolFetchedAt: string|null, debug: object|null }>}
 */
export async function fetchInstagramStats(itemId, { force = false, usage = null, beimWarten = warteToast, pauseMs } = {}) {
  const result = await abrufen({
    item_id: itemId,
    force,
    ...(usage ? { usage } : {})
  }, { item_id: itemId }, { beimWarten, pauseMs });

  return {
    item: result.item,
    source: result.source || 'meta',
    poolFetchedAt: result.pool_fetched_at || null,
    debug: result.debug || null,
    metaUsage: result.meta_usage || null,
    rateLimited: result.rate_limited === true
  };
}

/**
 * Dieselben Instagram-Daten wie das Haekchen, ohne eine Zeile zu schreiben.
 * Der Drawer fuellt seine Felder daraus und legt die Reichweite erst beim
 * Speichern auf den neuen Eintrag.
 */
export async function previewInstagramStats(link, { beimWarten = warteToast, pauseMs } = {}) {
  const ziel = { preview: true, link };
  const result = await abrufen(ziel, ziel, { beimWarten, pauseMs });

  return {
    username: result.username,
    source: result.source || 'meta',
    fields: result.fields || {}
  };
}
