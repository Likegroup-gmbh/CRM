// _shared/instagram-post-apify.js
// Zahlen eines Instagram-Beitrags über Apify, wenn Meta ihn nicht liefert (post-link-abruf).
//
// Business Discovery braucht den Besitzer-Account und kennt nur Business-/Creator-Profile.
// Der Apify-Scraper nimmt direkt den Link, egal wem der Beitrag gehört (Marken-Post, Collab,
// privates Profil, falscher Creator am Post). Er kostet pro Lauf Geld und kommt deshalb erst nach
// dem Meta-Versuch. Das Ergebnis hat dieselbe Form wie ein Meta-Media-Objekt, damit apiPatch
// beide Wege gleich behandelt.

const apifyLauf = require('./tiktok/apify');
const { normalizeUsername, isValidUsername } = require('./instagram-graph');

// instagram-post-scraper braucht für einen Link etwa 6 bis 8 s, instagram-scraper rund 11 s
const ACTOR = { actorVar: 'APIFY_INSTAGRAM_POST_ACTOR', actorStandard: 'apify~instagram-post-scraper' };
// Ein Beitrag kostet wenige Cent; der Deckel schützt vor einem aus dem Ruder laufenden Lauf.
const MAX_USD = 0.1;
const WARTEN_MIN_S = 4;
const WARTEN_MAX_S = 20;
// Dataset-Abruf (meist unter 1 s, höchstens 6 s) und Antwort müssen noch in die Function-Zeit passen
const RESERVE_S = 5;

const MEDIA_TYP = { Video: 'VIDEO', Image: 'IMAGE', Sidecar: 'CAROUSEL_ALBUM' };

/** Zähler ≥ 0, sonst fehlt er: Apify meldet -1, wenn der Creator die Likes ausblendet. */
const zaehler = (wert) => (typeof wert === 'number' && Number.isFinite(wert) && wert >= 0 ? wert : undefined);

/** Actor-Eingabe für genau einen Beitrag. */
const eingabeFuer = (shortcode) => ({
  username: [`https://www.instagram.com/p/${shortcode}/`],
  resultsLimit: 1
});

/** Apify-Item im Format eines Meta-Media-Objekts. */
function mediaAusItem(item) {
  return {
    id: item.id || null,
    media_type: MEDIA_TYP[item.type] || null,
    timestamp: item.timestamp || null,
    permalink: item.url || null,
    view_count: zaehler(item.videoPlayCount ?? item.videoViewCount),
    like_count: zaehler(item.likesCount),
    comments_count: zaehler(item.commentsCount)
  };
}

/** Account, unter dem der Beitrag liegt (bei Collabs der, der ihn erstellt hat). */
function kontoAusItem(item) {
  const besitzer = normalizeUsername(item.ownerUsername);
  return isValidUsername(besitzer) ? besitzer : null;
}

/** Collab hat einen fremden Co-Autor. Ohne Co-Autor ist es organisches UGC. */
function istCollab(item) {
  const owner = kontoAusItem(item);
  const fremde = (Array.isArray(item?.coauthorProducers) ? item.coauthorProducers : [])
    .map((eintrag) => normalizeUsername(eintrag?.username || eintrag))
    .filter((name) => name && name !== owner);
  return fremde.length > 0;
}

/** Wartezeit des Laufs aus der verbleibenden Function-Zeit. */
const wartenAus = (verbleibendS) => Math.max(WARTEN_MIN_S, Math.min(WARTEN_MAX_S, Math.floor(verbleibendS - RESERVE_S)));

/**
 * @param {string} shortcode
 * @param {object} [opt]
 * @param {number} [opt.verbleibendS] - Sekunden, die die Function noch hat
 * @param {object} [opt.env]
 * @param {object} [opt.apify] - für Tests
 * @returns {Promise<{ ok: true, media: object, username: string|null } | { ok: false, error: string }>}
 */
async function findMediaViaApify(shortcode, { verbleibendS = 26, env = process.env, apify = apifyLauf } = {}) {
  const konfig = apify.apifyKonfig(env, ACTOR);
  if (!konfig.token) return { ok: false, error: 'APIFY_TOKEN fehlt' };
  konfig.maxUsd = Math.min(konfig.maxUsd, MAX_USD);

  const start = await apify.laufStarten(konfig, eingabeFuer(shortcode), { wartenS: wartenAus(verbleibendS) });
  if (!start.ok) return { ok: false, error: start.fehler };

  const { lauf } = start;
  if (!lauf.fertig) {
    // nicht liegen lassen: ein hängender Lauf kostet weiter
    if (lauf.runId) await apify.laufAbbrechen(konfig, lauf.runId).catch(() => null);
    return { ok: false, error: 'Apify war nicht rechtzeitig fertig – bitte nochmal abrufen.' };
  }
  if (!lauf.datasetId) return { ok: false, error: lauf.statusText || `Apify-Lauf ${lauf.status}` };

  const daten = await apify.laufItems(konfig, lauf.datasetId);
  if (!daten.ok) return { ok: false, error: daten.fehler };

  const item = daten.items.find((it) => it?.shortCode === shortcode && !it.error);
  if (!item) {
    const fehlerItem = daten.items.find((it) => it?.error);
    return {
      ok: false,
      error: fehlerItem?.errorDescription || fehlerItem?.error || 'Apify findet den Beitrag nicht (privat, gelöscht oder Link falsch).'
    };
  }
  return { ok: true, media: mediaAusItem(item), username: kontoAusItem(item), collab: istCollab(item) };
}

module.exports = { findMediaViaApify, mediaAusItem, istCollab, eingabeFuer, wartenAus };
