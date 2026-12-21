// _shared/instagram-apify-profil.js
// Ersatzweg fuer sourcing-instagram-stats, wenn das Meta-Kontingent voll ist: Profil und Reels
// ueber Apify. Zwei Laeufe parallel, weil der Reel-Scraper keine Follower kennt:
// apify/instagram-reel-scraper liefert die Reels fuer den CPM, apify/instagram-profile-scraper
// Follower, Bio und Profilbild. Ein Lauf dauert laenger als die Function: der Client startet und
// fragt dann den Stand ab. Das Ergebnis hat die Form von Business Discovery, damit Rechnung und
// Pool beide Wege gleich behandeln.

const apifyLauf = require('./tiktok/apify');
const { actorInput } = require('./instagram-reels/eingabe');
const { normalizeUsername } = require('./instagram-graph');

const REEL_ACTOR = { actorVar: 'APIFY_INSTAGRAM_ACTOR', actorStandard: 'apify~instagram-reel-scraper' };
const PROFIL_ACTOR = { actorVar: 'APIFY_INSTAGRAM_PROFILE_ACTOR', actorStandard: 'apify~instagram-profile-scraper' };
// Wie die Admin-Seite: nach frischen Reels, Werbung und Trials bleibt meist ein voller 30er
const REELS = 50;
// Der Start kommt nach dem gescheiterten Meta-Call und wartet nicht auf das Ergebnis
const START_WARTEN_S = 1;
// Stand 8 s + Dataset 6 s + Bilder und Speichern muessen in die 26 s der Function passen
const WARTEN_S = 8;

const zahl = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);
// Fehler-Items tragen error (z. B. not_found, no_items) und keine id
const istFehlerItem = (item) => !!text(item?.error) && !item.id;
const istVideo = (item) => item.type === 'Video' || item.productType === 'clips';

function konfigs(env, apify) {
  return { reels: apify.apifyKonfig(env, REEL_ACTOR), profil: apify.apifyKonfig(env, PROFIL_ACTOR) };
}

/**
 * Beide Laeufe starten. Scheitert nur der Profil-Lauf, geht es ohne weiter (Follower aus dem Pool).
 * @returns {Promise<{ ok: true, runs: { reels: string, profil: string|null } } | { ok: false, fehler: string }>}
 */
async function apifyStarten(username, { env = process.env, apify = apifyLauf, opts = {} } = {}) {
  const k = konfigs(env, apify);
  if (!k.reels.token) return { ok: false, fehler: 'APIFY_TOKEN fehlt' };

  const [reels, profil] = await Promise.all([
    apify.laufStarten(k.reels, actorInput({ profil: username, anzahl: REELS }), { ...opts, wartenS: START_WARTEN_S }),
    apify.laufStarten(k.profil, { usernames: [username] }, { ...opts, wartenS: START_WARTEN_S }),
  ]);
  const profilRun = profil.ok ? profil.lauf.runId : null;
  if (!reels.ok || !reels.lauf.runId) {
    // nicht liegen lassen: ein laufender Profil-Lauf kostet weiter
    if (profilRun) await apify.laufAbbrechen(k.profil, profilRun, opts).catch(() => null);
    return { ok: false, fehler: reels.fehler || 'Apify-Lauf ohne ID' };
  }
  if (!profil.ok) console.warn('⚠️ instagram-apify-profil: Profil-Lauf nicht gestartet:', profil.fehler);
  return { ok: true, runs: { reels: reels.lauf.runId, profil: profilRun } };
}

async function itemsVon(konfig, lauf, apify, opts) {
  if (!lauf.datasetId) return { ok: false, fehler: `Apify-Lauf endete mit ${lauf.status || 'unbekannt'}` };
  return apify.laufItems(konfig, lauf.datasetId, opts);
}

/**
 * Stand beider Laeufe. Erst wenn beide fertig sind, kommen die Items.
 * @returns {Promise<{ ok: true, fertig: false } | { ok: true, fertig: true, reelItems: object[], profilItems: object[] }
 *   | { ok: false, fehler: string }>}
 */
async function apifyStand(runs, { env = process.env, apify = apifyLauf, opts = {} } = {}) {
  const k = konfigs(env, apify);
  if (!k.reels.token) return { ok: false, fehler: 'APIFY_TOKEN fehlt' };

  const [reels, profil] = await Promise.all([
    apify.laufStand(k.reels, runs.reels, { ...opts, wartenS: WARTEN_S }),
    runs.profil ? apify.laufStand(k.profil, runs.profil, { ...opts, wartenS: WARTEN_S }) : null,
  ]);
  if (!reels.ok) return { ok: false, fehler: reels.fehler };
  const profilLauf = profil?.ok ? profil.lauf : null;
  if (!reels.lauf.fertig || (profilLauf && !profilLauf.fertig)) return { ok: true, fertig: false };

  const [reelItems, profilItems] = await Promise.all([
    itemsVon(k.reels, reels.lauf, apify, opts),
    profilLauf ? itemsVon(k.profil, profilLauf, apify, opts) : { ok: true, items: [] },
  ]);
  if (!reelItems.ok) return { ok: false, fehler: `Ergebnisse nicht abrufbar: ${reelItems.fehler}` };
  if (!profilItems.ok) console.warn('⚠️ instagram-apify-profil: Profil-Ergebnis fehlt:', profilItems.fehler);
  return { ok: true, fertig: true, reelItems: reelItems.items, profilItems: profilItems.ok ? profilItems.items : [] };
}

/** Reel-Item im Format eines Business-Discovery-Media-Objekts. */
function mediaAusReel(item) {
  const shortCode = text(item.shortCode);
  return {
    id: String(item.id || shortCode || ''),
    media_type: istVideo(item) ? 'VIDEO' : 'IMAGE',
    view_count: zahl(item.videoPlayCount) ?? zahl(item.videoViewCount),
    like_count: zahl(item.likesCount),
    comments_count: zahl(item.commentsCount),
    timestamp: text(item.timestamp),
    permalink: shortCode ? `https://www.instagram.com/reel/${shortCode}/` : text(item.url),
    caption: typeof item.caption === 'string' ? item.caption : null,
    thumbnail_url: text(item.displayUrl) || text(item.images?.[0]),
    ...(item.paidPartnership === true ? { ad_marker: 'paid partnership' } : {}),
  };
}

function fehlerText(items) {
  const f = items.find(istFehlerItem);
  if (!f) return 'Profil liefert keine Reels (privat, gesperrt oder leer)';
  const roh = `${f.error} ${f.errorDescription || ''}`;
  if (/private/i.test(roh)) return 'Profil ist privat';
  if (/not.?found|not.?exist|unavailable/i.test(roh)) return 'Profil nicht gefunden';
  return `Instagram: ${text(f.errorDescription) || f.error}`;
}

/**
 * Profil und Media aus beiden Datasets. Reels anderer Accounts (Collabs, falsche runId) fallen raus.
 * Fehlt der Profil-Lauf, kommen die Follower aus dem Pool.
 * @returns {{ ok: true, profile: object, media: object[] } | { ok: false, fehler: string }}
 */
function profilAusApify({ reelItems = [], profilItems = [], username, pool = null }) {
  const p = profilItems.find((it) => !istFehlerItem(it) && normalizeUsername(it.username) === username) || null;
  if (p?.private === true) return { ok: false, fehler: 'Profil ist privat' };

  const reels = reelItems.filter((it) => it && !istFehlerItem(it) && it.isPinned !== true);
  const eigene = reels.filter((it) => normalizeUsername(it.ownerUsername) === username);
  if (reels.length && !eigene.length) {
    return { ok: false, fehler: `Das Ergebnis gehört zu @${normalizeUsername(reels[0].ownerUsername)}, nicht zu @${username}` };
  }
  if (!eigene.length) return { ok: false, fehler: fehlerText([...reelItems, ...profilItems]) };

  return {
    ok: true,
    profile: {
      username,
      name: text(p?.fullName) || text(eigene[0].ownerFullName),
      followers_count: zahl(p?.followersCount) ?? pool?.follower_instagram ?? null,
      media_count: zahl(p?.postsCount) ?? null,
      profile_picture_url: text(p?.profilePicUrlHD) || text(p?.profilePicUrl),
      biography: text(p?.biography),
      website: text(p?.externalUrl),
    },
    media: eigene.map(mediaAusReel),
  };
}

module.exports = {
  REEL_ACTOR,
  PROFIL_ACTOR,
  REELS,
  WARTEN_S,
  apifyStarten,
  apifyStand,
  mediaAusReel,
  profilAusApify,
};
