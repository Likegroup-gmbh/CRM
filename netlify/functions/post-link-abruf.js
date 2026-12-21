// Netlify Function: post-link-abruf
// Zahlen zum Link eines Posts bei Instagram oder TikTok holen (ADR 0078, Link-Weg der Auswertung).
//
// POST { postId, runId? } -> { ok: true, post } | { ok: true, pending: true, runId } | { error, hint }
//
// Meta liefert Aufrufe, Likes und Kommentare exakt per Shortcode, deshalb ist der Post danach
// bestätigt (source api). Felder aus einem Screenshot (sie stehen in confidence) bleiben, denn
// bei Konflikten gewinnt der Screenshot; ein Entwurf mit noch ungeprüften KI-Werten bleibt Entwurf.
// Stories kennt Business Discovery nicht: der Link bleibt gespeichert, die Antwort sagt warum.
// Collab-Posts sucht der Abruf beim Creator. Organisches UGC ist kein Collab
// und liegt auf dem Account aus dem Link oder aus dem Feld Account.
//
// Findet Meta den Beitrag nicht (anderes Profil, kein Business-Account, Token, Rate-Limit), holt
// Apify die Zahlen direkt per Link, egal wem der Beitrag gehört (ADR 0093). Meta bleibt der erste
// Versuch, weil es nichts kostet. Als Account am Post steht danach der echte Besitzer.
//
// TikTok-Links gehen immer über Apify (ADR 0094). Der Lauf kann länger dauern als eine Function:
// ohne runId startet er, ist er nach 10 s nicht fertig, kommt pending mit runId zurück, und der
// Client fragt mit derselben postId und der runId weiter, bis der Post kommt.
//
// Wer den Post unter RLS sieht, darf abrufen (post-zugriff). Meta- und Apify-Token bleiben serverseitig.

const { normalizeUsername, isValidUsername } = require('./_shared/instagram-graph');
const {
  extractShortcode, extractOwner, findeBeitrag, findMediaByShortcode, abrufHinweis, kennzahlenAusMedia, plattformAusMedia
} = require('./_shared/instagram-post-abruf');
const { findMediaViaApify } = require('./_shared/instagram-post-apify');
const { istRunId } = require('./_shared/tiktok/apify');
const { videoLink } = require('./_shared/tiktok/eingabe');
const { holeTikTokVideo, kennzahlenAusVideo } = require('./_shared/tiktok/post-abruf');
const {
  TABELLE, POST_SPALTEN, bearer, callerClient, serviceClient, json, postIdAus, liesPostAlsAufrufer
} = require('./_shared/post-zugriff');
const { verifyAuth, authErrorBody } = require('./_shared/verify-auth');

const STORY_HINWEIS = 'Stories liefert die Instagram-API nicht. Bitte einen Screenshot der Story-Insights einfügen.';
const TIKTOK_LINK_HINWEIS = 'Kein gültiger TikTok-Video-Link (erwartet tiktok.com/@name/video/… oder einen Kurzlink vm.tiktok.com/…).';

const istTikTokLink = (link) => /tiktok\.com/i.test(String(link || ''));

/** Grund, warum der Link nicht abrufbar ist, sonst null. */
function abrufSperre(post) {
  const link = String(post?.link || '').trim();
  if (!link) return 'Am Post ist noch kein Link hinterlegt.';
  if (/instagram\.com\/stories\//i.test(link)) return STORY_HINWEIS;
  if (istTikTokLink(link)) return videoLink(link) ? null : TIKTOK_LINK_HINWEIS;
  if (post.plattform === 'ig_story') return STORY_HINWEIS;
  if (!extractShortcode(link)) return 'Kein gültiger Instagram-Link (erwartet /reel/, /p/ oder /tv/).';
  return null;
}

/** Felder aus einem Screenshot: alles, wofür die KI eine Konfidenz hinterlegt hat. */
const screenshotFelder = (post) => Object.keys(post?.confidence || {});

/**
 * Update aus Zahlen der Plattform, gleiche Regeln für Instagram und TikTok. API-Zahlen ersetzen
 * eigene und manuelle Werte, nie die aus einem Screenshot; ein Entwurf mit KI-Werten bleibt Entwurf.
 * `raw` landet in api_raw, `datum` ist der Tag des Posts (YYYY-MM-DD).
 */
function patchAus(post, { kennzahlen, plattform, username, datum, raw, userId, jetzt }) {
  const vomScreenshot = new Set(screenshotFelder(post));
  const metrics = { ...(post.metrics || {}) };
  Object.entries(kennzahlen).forEach(([key, wert]) => {
    if (!vomScreenshot.has(key)) metrics[key] = wert;
  });
  const offenVonKi = post.status === 'draft' && vomScreenshot.size > 0;
  return {
    metrics,
    plattform,
    account_handle: username || post.account_handle || null,
    posted_at: datum || post.posted_at || null,
    measured_at: jetzt.toISOString().slice(0, 10),
    api_raw: { ...raw, abgerufen_at: jetzt.toISOString() },
    source: vomScreenshot.size ? 'ki' : 'api',
    ...(offenVonKi ? {} : { status: 'confirmed', confirmed_by: userId, confirmed_at: jetzt.toISOString() })
  };
}

/** Update aus dem Instagram-Media-Objekt. postArt ist 'collab' oder 'ugc'. */
function apiPatch(post, media, { username, shortcode, userId, quelle = 'meta', postArt = 'collab', jetzt = new Date() }) {
  return patchAus(post, {
    kennzahlen: kennzahlenAusMedia(media),
    plattform: plattformAusMedia(media, post.plattform),
    username,
    datum: media.timestamp ? String(media.timestamp).slice(0, 10) : null,
    raw: {
      media_id: media.id,
      media_type: media.media_type || null,
      permalink: media.permalink || null,
      timestamp: media.timestamp || null,
      username,
      shortcode,
      post_art: postArt,
      quelle
    },
    userId,
    jetzt
  });
}

/** Update aus dem TikTok-Video (videoZeile). Account am Post ist der Autor des Videos. */
function tiktokPatch(post, video, { userId, jetzt = new Date() }) {
  const username = video.autor ? video.autor.toLowerCase() : null;
  return patchAus(post, {
    kennzahlen: kennzahlenAusVideo(video),
    plattform: 'tiktok',
    username,
    datum: video.datum ? String(video.datum).slice(0, 10) : null,
    raw: {
      media_id: video.id || null,
      permalink: video.url || null,
      timestamp: video.datum || null,
      username,
      quelle: 'apify'
    },
    userId,
    jetzt
  });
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
  verifyAuth, callerClient, serviceClient, findMedia: findMediaByShortcode, findMediaApify: findMediaViaApify,
  findTikTok: holeTikTokVideo
};

/** runId aus dem Body: null ohne, false wenn sie keine Apify-Run-ID ist. */
function runIdAus(event) {
  let roh;
  try {
    roh = JSON.parse(event?.body || '{}').runId;
  } catch {
    return null;
  }
  if (roh == null || roh === '') return null;
  return istRunId(roh) ? roh : false;
}

async function speichereAbruf(service, postId, patch) {
  const { data, error } = await service.from(TABELLE).update(patch).eq('id', postId).select(POST_SPALTEN).single();
  if (error) return json(500, { error: `Speichern fehlgeschlagen: ${error.message}` });
  return json(200, { ok: true, post: data });
}

/** TikTok-Link: Lauf starten oder weiterfragen, bei fertigem Lauf den Post schreiben. */
async function tiktokAbruf(d, { post, postId, runId, userId, service }) {
  const res = await d.findTikTok(post.link, { runId });
  if (!res.ok) {
    const hint = `TikTok-Abruf fehlgeschlagen: ${res.error}`;
    return json(502, { error: res.error, hint, retryable: false });
  }
  if (res.pending) return json(200, { ok: true, pending: true, runId: res.runId });
  return speichereAbruf(service, postId, tiktokPatch(post, res.video, { userId }));
}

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

/**
 * Abruf für einen schon gelesenen Post, unabhängig davon, wer ihn angestoßen hat (Team oder
 * Creator-Dashboard, dort ohne userId). Antwort wie die Function: { statusCode, body }.
 */
async function abrufAusfuehren(deps, { post, runId = null, userId = null, service }) {
  const d = { ...defaults, ...deps };
  const postId = post.id;
  const sperre = abrufSperre(post);
  if (sperre) return json(400, { error: sperre, hint: sperre });
  if (istTikTokLink(post.link)) return tiktokAbruf(d, { post, postId, runId, userId, service });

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
    username: gefunden.konto, shortcode, userId, quelle: gefunden.quelle, postArt: gefunden.postArt
  });
  return speichereAbruf(service, postId, patch);
}

function createHandler(deps = {}) {
  const d = { ...defaults, ...deps };

  return async (event) => {
    if (event.httpMethod !== 'POST') return json(405, { error: 'Method not allowed' });
    const auth = await d.verifyAuth(event);
    if (!auth.user) return json(401, authErrorBody(auth));

    const postId = postIdAus(event);
    if (!postId) return json(400, { error: 'postId fehlt' });
    const runId = runIdAus(event);
    if (runId === false) return json(400, { error: 'runId ist ungültig' });

    const caller = d.callerClient(bearer(event));
    const service = d.serviceClient();
    if (!caller || !service) return json(500, { error: 'Serverkonfiguration unvollständig' });

    const gelesen = await liesPostAlsAufrufer(caller, postId);
    if (gelesen.response) return gelesen.response;
    return abrufAusfuehren(d, { post: gelesen.post, runId, userId: auth.user.id, service });
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
exports.abrufAusfuehren = abrufAusfuehren;
exports.abrufSperre = abrufSperre;
exports.apiPatch = apiPatch;
exports.tiktokPatch = tiktokPatch;
