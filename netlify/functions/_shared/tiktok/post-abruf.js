// _shared/tiktok/post-abruf.js
// Zahlen eines einzelnen TikTok-Videos über Apify (post-link-abruf, ADR 0094). Gleicher Actor
// und gleiche Auswertung wie die Admin-Seite TikTok-API (videoLink, auswerten): ein Link ergibt ein
// Video. TikTok kennt keinen kostenlosen Weg wie Meta, deshalb kostet jeder Abruf einen Lauf.
//
// Ein Lauf kann länger dauern als die 26 s einer Function. Der erste Aufruf startet und wartet
// bis zu 10 s, ist der Lauf dann nicht fertig, kommt die runId zurück. Der Client fragt mit ihr den
// Stand ab (laufBisFertig), bis das Video da ist. Wer den fertigen Lauf zuerst sieht, schreibt.

const apifyLauf = require('./apify');
const { actorInput, videoLink } = require('./eingabe');
const { auswerten } = require('./ergebnis');

// Ein Video kostet wenige Cent; der Deckel schützt vor einem aus dem Ruder laufenden Lauf.
// Apify lehnt für clockworks~tiktok-scraper jeden Deckel unter 0,50 $ ab (HTTP 400).
const MAX_USD = 0.5;
// Lauf-Abfrage (10 s plus Puffer) + Dataset (höchstens 6 s) + Speichern müssen in die 26 s passen
const WARTEN_S = 10;
const VIDEO_ID = /\/(?:video|photo)\/(\d{8,25})/;

const FEHLER_TEXTE = [
  [/private/i, 'Das Video ist privat'],
  [/not.?found|not.?exist|unavailable|removed|deleted/i, 'Das Video gibt es nicht mehr oder der Link stimmt nicht']
];

const videoIdAus = (link) => String(link || '').match(VIDEO_ID)?.[1] || null;

/** Actor-Eingabe für genau ein Video. */
const eingabeFuer = (kanonischerLink) => actorInput({ videos: [kanonischerLink], profile: [], anzahl: 1 });

/** Aufrufe, Likes, Kommentare, Geteilt und Gespeichert; was TikTok nicht liefert, fehlt statt 0. */
function kennzahlenAusVideo(video) {
  const out = {};
  const setze = (key, wert) => { if (typeof wert === 'number' && Number.isFinite(wert)) out[key] = wert; };
  setze('views', video?.aufrufe);
  setze('likes', video?.likes);
  setze('comments', video?.kommentare);
  setze('shares', video?.shares);
  setze('saves', video?.gespeichert);
  return out;
}

function fehlerText(fehler, lauf) {
  const roh = fehler[0] ? `${fehler[0].code} ${fehler[0].text}` : '';
  const treffer = FEHLER_TEXTE.find(([re]) => re.test(roh));
  if (treffer) return treffer[1];
  if (fehler[0]?.text) return `TikTok: ${fehler[0].text}`;
  if (lauf?.status && lauf.status !== 'SUCCEEDED') return `Apify-Lauf endete mit ${lauf.status}`;
  return 'TikTok liefert das Video nicht (privat, gelöscht oder Link falsch)';
}

/**
 * Das Video zum Link aus den Dataset-Items. Trägt der Link eine Video-ID, zählt nur dieses Video,
 * bei Kurzlinks das einzige gelieferte.
 * @returns {{ ok: true, video: object } | { ok: false, error: string }}
 */
function videoAusItems(items, link, lauf) {
  const { videos, fehler } = auswerten(items);
  const id = videoIdAus(link);
  const video = id ? videos.find((v) => v.id === id) : videos[0];
  if (video) return { ok: true, video };
  if (videos.length) return { ok: false, error: 'TikTok lieferte ein anderes Video als das im Link' };
  return { ok: false, error: fehlerText(fehler, lauf) };
}

/**
 * Lauf für den Link starten (ohne runId) oder den Stand eines laufenden abfragen (mit runId).
 * @param {string} link
 * @param {{ runId?: string|null, env?: object, apify?: object }} [opt] - apify für Tests
 * @returns {Promise<{ ok: true, pending: true, runId: string } | { ok: true, video: object } | { ok: false, error: string }>}
 */
async function holeTikTokVideo(link, { runId = null, env = process.env, apify = apifyLauf } = {}) {
  const kanonisch = videoLink(link);
  if (!kanonisch) return { ok: false, error: 'Kein gültiger TikTok-Video-Link' };
  const konfig = apify.apifyKonfig(env);
  if (!konfig.token) return { ok: false, error: 'APIFY_TOKEN fehlt in der Netlify-Umgebung' };
  konfig.maxUsd = Math.min(konfig.maxUsd, MAX_USD);

  const r = runId
    ? await apify.laufStand(konfig, runId, { wartenS: WARTEN_S })
    : await apify.laufStarten(konfig, eingabeFuer(kanonisch), { wartenS: WARTEN_S });
  if (!r.ok) return { ok: false, error: r.fehler };

  const { lauf } = r;
  if (!lauf.fertig) return { ok: true, pending: true, runId: lauf.runId };
  if (!lauf.datasetId) return { ok: false, error: lauf.statusText || `Apify-Lauf endete mit ${lauf.status || 'unbekannt'}` };

  const daten = await apify.laufItems(konfig, lauf.datasetId);
  if (!daten.ok) return { ok: false, error: `Ergebnisse nicht abrufbar: ${daten.fehler}` };
  return videoAusItems(daten.items, kanonisch, lauf);
}

module.exports = { MAX_USD, WARTEN_S, videoIdAus, eingabeFuer, kennzahlenAusVideo, videoAusItems, holeTikTokVideo };
