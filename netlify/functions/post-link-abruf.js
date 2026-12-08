// Netlify Function: post-link-abruf
// Zahlen zum Link eines Posts bei Instagram holen (ADR 0078, Link-Weg der Auswertung).
//
// POST { postId } -> { ok: true, post } | { error, hint }
//
// Meta liefert Aufrufe, Likes und Kommentare exakt per Shortcode, deshalb ist der Post danach
// bestätigt (source api). Felder aus einem Screenshot (sie stehen in confidence) bleiben, denn
// bei Konflikten gewinnt der Screenshot; ein Entwurf mit noch ungeprüften KI-Werten bleibt Entwurf.
// Stories und TikTok kennt Business Discovery nicht: der Link bleibt gespeichert, die Antwort
// sagt warum. Collab-Posts sucht der Abruf beim Creator. Organisches UGC ist kein Collab
// und liegt auf dem Account aus dem Link oder aus dem Feld Account.
//
// Findet Meta den Beitrag nicht (anderes Profil, kein Business-Account, Token, Rate-Limit), holt
// Apify die Zahlen direkt per Link, egal wem der Beitrag gehört (ADR 0093). Meta bleibt der erste
// Versuch, weil es nichts kostet. Als Account am Post steht danach der echte Besitzer.
//
// Wer den Post unter RLS sieht, darf abrufen (post-zugriff). Meta- und Apify-Token bleiben serverseitig.

const { normalizeUsername, isValidUsername } = require('./_shared/instagram-graph');
const {
  extractShortcode, extractOwner, findeBeitrag, findMediaByShortcode, abrufHinweis, kennzahlenAusMedia, plattformAusMedia
} = require('./_shared/instagram-post-abruf');
const { findMediaViaApify } = require('./_shared/instagram-post-apify');
const {
  TABELLE, POST_SPALTEN, bearer, callerClient, serviceClient, json, postIdAus, liesPostAlsAufrufer
} = require('./_shared/post-zugriff');
const { verifyAuth, authErrorBody } = require('./_shared/verify-auth');

const STORY_HINWEIS = 'Stories liefert die Instagram-API nicht. Bitte einen Screenshot der Story-Insights einfügen.';
const TIKTOK_HINWEIS = 'TikTok ist nicht angebunden. Bitte einen Screenshot der Insights einfügen.';

/** Grund, warum der Link nicht abrufbar ist, sonst null. */
function abrufSperre(post) {
  const link = String(post?.link || '').trim();
  if (!link) return 'Am Post ist noch kein Link hinterlegt.';
  if (post.plattform === 'ig_story' || /instagram\.com\/stories\//i.test(link)) return STORY_HINWEIS;
  if (post.plattform === 'tiktok' || /tiktok\.com/i.test(link)) return TIKTOK_HINWEIS;
  if (!extractShortcode(link)) return 'Kein gültiger Instagram-Link (erwartet /reel/, /p/ oder /tv/).';
  return null;
}

/** Felder aus einem Screenshot: alles, wofür die KI eine Konfidenz hinterlegt hat. */
const screenshotFelder = (post) => Object.keys(post?.confidence || {});

/**
 * Update aus dem Media-Objekt. API-Zahlen ersetzen eigene und manuelle Werte, nie die aus
 * einem Screenshot. postArt ist 'collab' oder 'ugc'.
 */
function apiPatch(post, media, { username, shortcode, userId, quelle = 'meta', postArt = 'collab', jetzt = new Date() }) {
  const vomScreenshot = new Set(screenshotFelder(post));
  const metrics = { ...(post.metrics || {}) };
  Object.entries(kennzahlenAusMedia(media)).forEach(([key, wert]) => {
    if (!vomScreenshot.has(key)) metrics[key] = wert;
  });
  const offenVonKi = post.status === 'draft' && vomScreenshot.size > 0;
  const datum = media.timestamp ? String(media.timestamp).slice(0, 10) : null;
  return {
    metrics,
    plattform: plattformAusMedia(media, post.plattform),
    account_handle: username,
    posted_at: datum || post.posted_at || null,
    measured_at: jetzt.toISOString().slice(0, 10),
    api_raw: {
      media_id: media.id,
      media_type: media.media_type || null,
      permalink: media.permalink || null,
      timestamp: media.timestamp || null,
      username,
      shortcode,
      post_art: postArt,
      quelle,
      abgerufen_at: jetzt.toISOString()
    },
    source: vomScreenshot.size ? 'ki' : 'api',
    ...(offenVonKi ? {} : { status: 'confirmed', confirmed_by: userId, confirmed_at: jetzt.toISOString() })
  };
}

/** Account aus dem Feld Account, sonst der Handle im Link. Dort liegt organisches UGC. */
function benannterAccount(post) {
  const ausPost = normalizeUsername(post.account_handle);
  if (isValidUsername(ausPost)) return ausPost;
  const ausLink = extractOwner(post.link);
  return isValidUsername(ausLink) ? ausLink : null;
}

async function creatorFuer(service, post) {
  const { data: koop } = await service
    .from('kooperationen')
    .select('creator:creator_id(instagram)')
    .eq('id', post.kooperation_id)
    .maybeSingle();
  const creator = normalizeUsername(koop?.creator?.instagram);
  return isValidUsername(creator) ? creator : null;
}

const defaults = {
  verifyAuth, callerClient, serviceClient, findMedia: findMediaByShortcode, findMediaApify: findMediaViaApify
};

// Function-Timeout 26 s (netlify.toml); der Rest ist Puffer für Speichern und Antwort
const LAUFZEIT_MS = 24000;

/** Apify kennt Co-Autoren. Fehlt das Flag, ist ein fremder Besitzer organisches UGC. */
function artAusApify(apify, creator) {
  if (apify.collab === true) return 'collab';
  if (apify.collab === false) return 'ugc';
  if (apify.username && creator && apify.username !== creator) return 'ugc';
  return 'collab';
}

/**
 * Meta zuerst (kostenlos), bei jedem Fehlschlag Apify per Link.
 * @returns {Promise<{ ok: true, media: object, konto: string|null, quelle: 'meta'|'apify', postArt: 'collab'|'ugc' }
 *   | { ok: false, res: object|null, apifyFehler?: string }>}
 */
async function holeMedia(d, { creator, benannt, shortcode, start }) {
  const metaBereit = Boolean((creator || benannt) && process.env.META_ACCESS_TOKEN && process.env.META_IG_USER_ID);
  const res = metaBereit ? await findeBeitrag({ creator, benannt, shortcode }, d.findMedia) : null;
  if (res?.ok) return { ok: true, media: res.media, konto: res.username, quelle: 'meta', postArt: res.postArt };

  if (!process.env.APIFY_TOKEN) return { ok: false, res };
  const verbleibendS = (LAUFZEIT_MS - (Date.now() - start)) / 1000;
  const apify = await d.findMediaApify(shortcode, { verbleibendS });
  if (apify.ok) {
    return {
      ok: true,
      media: apify.media,
      konto: apify.username || benannt || creator,
      quelle: 'apify',
      postArt: artAusApify(apify, creator)
    };
  }
  return { ok: false, res, apifyFehler: apify.error };
}

/** Antwort, wenn weder Meta noch Apify Zahlen geliefert haben. */
function abrufFehler({ res, apifyFehler }, username) {
  if (!res) {
    const hint = `Apify-Abruf fehlgeschlagen: ${apifyFehler}`;
    return json(502, { error: apifyFehler, hint, retryable: false });
  }
  const meta = abrufHinweis(res, username);
  return json(res.rate_limited ? 429 : 502, {
    error: res.error,
    error_code: res.error_code,
    retryable: Boolean(res.rate_limited),
    hint: apifyFehler ? `${meta} Auch der Abruf über Apify ist gescheitert: ${apifyFehler}` : meta
  });
}

function createHandler(deps = {}) {
  const d = { ...defaults, ...deps };

  return async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const auth = await d.verifyAuth(event);
    if (!auth.user) return json(401, authErrorBody(auth));

    const postId = postIdAus(event);
    if (!postId) return json(400, { error: 'postId fehlt' });

    const caller = d.callerClient(bearer(event));
    const service = d.serviceClient();
    if (!caller || !service) return json(500, { error: 'Serverkonfiguration unvollständig' });

    const gelesen = await liesPostAlsAufrufer(caller, postId);
    if (gelesen.response) return gelesen.response;
    const { post } = gelesen;

    const sperre = abrufSperre(post);
    if (sperre) return json(400, { error: sperre, hint: sperre });

    const creator = await creatorFuer(service, post);
    const benannt = benannterAccount(post);
    const apifyBereit = Boolean(process.env.APIFY_TOKEN);
    if (!creator && !benannt && !apifyBereit) {
      const hint = 'Beim Creator ist kein Instagram-Profil hinterlegt – Account am Post eintragen oder Screenshot nutzen.';
      return json(400, { error: hint, hint });
    }
    if ((creator || benannt) && !apifyBereit && (!process.env.META_ACCESS_TOKEN || !process.env.META_IG_USER_ID)) {
      return json(500, { error: 'Meta-Env fehlt (META_ACCESS_TOKEN / META_IG_USER_ID)' });
    }

    const shortcode = extractShortcode(post.link);
    const gefunden = await holeMedia(d, { creator, benannt, shortcode, start: Date.now() });
    if (!gefunden.ok) return abrufFehler(gefunden, benannt || creator);

    const patch = apiPatch(post, gefunden.media, {
      username: gefunden.konto, shortcode, userId: auth.user.id, quelle: gefunden.quelle, postArt: gefunden.postArt
    });
    const { data, error } = await service.from(TABELLE).update(patch).eq('id', postId).select(POST_SPALTEN).single();
    if (error) return json(500, { error: `Speichern fehlgeschlagen: ${error.message}` });
    return json(200, { ok: true, post: data });
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
exports.abrufSperre = abrufSperre;
exports.apiPatch = apiPatch;
