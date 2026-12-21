// Netlify Function: sourcing-instagram-stats
// Holt Instagram-Daten fuer eine Sourcing-Zeile und schreibt Name, Follower,
// Views-Schnitte und die CPM-Werte in public.creator_auswahl_items
// (Haekchen-Button neben dem Instagram-Link).
//
// Die Tabelle zeigt nicht cpm_ig_*, sondern rechnet ig_views_* mit dem TKP der
// Liste (creator_auswahl.tkp). cpm_ig_* bleiben als Referenzwert bei 25 EUR.
//
// POST { item_id: '<uuid>', force?: boolean, usage?: { call_count, total_time, total_cputime } }
// POST { preview: true, link: '<instagram-url>' }
// POST { aktion: 'apify-stand', runs: { reels, profil }, item_id | preview+link }
//   -> preview schreibt keine Casting-Zeile. Der Drawer zeigt die Felder, bevor
//      der Eintrag existiert. Pool und Meta laufen wie beim Haekchen.
//   -> Vor dem Meta-Abruf wird public.sourcing_creator gefragt: derselbe
//      Creator steckt oft in mehreren Listen. Ist der Handle dort bekannt,
//      werden die Werte aus dem Pool in die Zeile kopiert und Meta bleibt
//      unangetastet (kein Quota-Verbrauch, keine Dubletten-Pflege).
//   -> force: true erzwingt den Meta-Abruf und aktualisiert den Pool. Das
//      Frontend schickt das beim zweiten Klick (Refresh-Zustand des Buttons).
//      Ebenso erzwingt eine veraltete ig_stats.calc_version einen neuen Abruf.
//   -> Meta-Abruf: Profil plus Seiten zu 50 Beitraegen, bis 35 verwertbare
//      Reels da sind oder das Kontingent keine weitere Seite hergibt
//      (pagingPlan: 3 Seiten, ab 50 % zwei, ab 80 % eine). Reels mit
//      Werbe- oder Co-Post-Kennzeichnung, Trial-Duplikate und alles juenger
//      als 4 Tage fallen aus der Rechnung. Der Views-Schnitt kommt aus genau
//      12 bzw. 30 sauberen Reels. Reicht der Rest nicht, bleibt der
//      betroffene Schnitt leer. Ausreisser werden nicht abgezogen, sondern
//      durch den naechst-aelteren organischen Reel ersetzt.
//      Das Profilbild wird in zwei AVIF-Groessen (640px + 128px Thumbnail)
//      nach Supabase Storage kopiert, da Metas CDN-URLs nach wenigen Tagen
//      ablaufen.
//   -> Meta-Kontingent voll und kein Pool-Stand (oder force): Apify springt ein
//      (_shared/instagram-apify-profil.js). Die Antwort ist dann
//      { ok, fertig: false, fallback: 'apify', runs }; der Client fragt mit
//      aktion 'apify-stand' nach, bis der Lauf fertig ist. Gerechnet und
//      gespeichert wird wie beim Meta-Abruf, mit source 'apify'.
//   -> zusaetzlich werden E-Mail, Telefon und Standort aus der Bio gelesen
//      (siehe _shared/bio-extract.js). Die API kennt diese Felder nicht,
//      Creator hinterlegen sie aber oft im Bio-Freitext. Die Kurzbeschreibung
//      ("Warum passend?") bleibt Freitext des Teams, die Bio wird dort nicht eingesetzt.
//
// Auth: Supabase Bearer-Token. Meta- und Apify-Token bleiben serverseitig.

const { createClient } = require('@supabase/supabase-js');
const { normalizeUsername, isValidUsername, storeImagePair } = require('./_shared/instagram-graph');
const { sanitizeUsage, budgetDecision } = require('./_shared/instagram-budget');
const { CALC_VERSION } = require('./_shared/instagram-cpm');
const { verifyAuth, authErrorBody } = require('./_shared/verify-auth');
const { istRunId } = require('./_shared/tiktok/apify');
const { apifyStarten, apifyStand, profilAusApify } = require('./_shared/instagram-apify-profil');
const { jsonResponse, dreissigerNachholen, fetchProfileWithMedia } = require('./_shared/sourcing-instagram-apply');
const { withUsage, poolAntwort, markiereFehler, speichereFrisch } = require('./_shared/sourcing-instagram-speichern');

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

const HINWEIS_LIMIT = 'Meta-Rate-Limit erreicht – später erneut versuchen.';
const HINWEIS_APIFY = 'Meta-Limit erreicht und der Instagram-Scraper ist gescheitert – später erneut versuchen.';
const HINWEIS_PROFIL = 'Link prüfen: das Profil muss öffentlich sein und Reels haben.';

const defaults = {
  createSupabase: () => (SUPABASE_URL && SERVICE_KEY ? createClient(SUPABASE_URL, SERVICE_KEY) : null),
  verifyAuth,
  fetchProfileWithMedia,
  apifyStarten,
  apifyStand,
  storeImagePair,
  env: process.env
};

/** runs aus dem Body: reels Pflicht, profil optional. */
function gueltigeRuns(runs) {
  if (!runs || typeof runs !== 'object' || !istRunId(runs.reels)) return null;
  if (runs.profil != null && !istRunId(runs.profil)) return null;
  return { reels: runs.reels, profil: runs.profil || null };
}

/** Zeile laden (oder fuer die Vorschau aus dem Link bauen). */
async function ladeItem(supabase, body, preview) {
  if (preview) {
    return {
      item: { name: null, link_instagram: String(body.link).trim(), email: null, telefon: null, wohnort: null }
    };
  }
  const { data, error } = await supabase
    .from('creator_auswahl_items')
    .select('id, name, link_instagram, email, telefon, wohnort, sourcing_creator_id')
    .eq('id', body.item_id)
    .single();
  if (error || !data) return { antwort: jsonResponse(404, { error: 'Sourcing-Eintrag nicht gefunden' }) };
  return { item: data };
}

const laeuft = (ctx, runs) => withUsage(200, {
  ok: true,
  fertig: false,
  fallback: 'apify',
  runs,
  item_id: ctx.itemId,
  username: ctx.username
}, ctx.echoedUsage);

/**
 * Meta ist voll: Apify starten. Ohne Token oder wenn der Start scheitert, bleibt es beim 429.
 * markieren: nach einem echten Fehlversuch bei Meta den Fehler an Zeile und Pool schreiben.
 */
async function metaVoll(ctx, d, { error, error_code = null }, { markieren }) {
  const start = d.env.APIFY_TOKEN ? await d.apifyStarten(ctx.username, { env: d.env }) : null;
  if (start?.ok) return laeuft(ctx, start.runs);
  if (start) console.warn(`⚠️ sourcing-instagram-stats: Apify-Start @${ctx.username} fehlgeschlagen:`, start.fehler);
  if (markieren) await markiereFehler(ctx, error);
  return withUsage(429, {
    error,
    error_code,
    retryable: true,
    hint: start ? `${HINWEIS_APIFY} (${start.fehler})` : HINWEIS_LIMIT
  }, ctx.echoedUsage);
}

async function apifyWeiter(ctx, d, runs) {
  const r = await d.apifyStand(runs, { env: d.env });
  if (!r.ok) {
    await markiereFehler(ctx, r.fehler);
    return jsonResponse(502, { error: r.fehler, hint: HINWEIS_APIFY });
  }
  if (!r.fertig) return laeuft(ctx, runs);

  const daten = profilAusApify({ ...r, username: ctx.username, pool: ctx.pool });
  if (!daten.ok) {
    await markiereFehler(ctx, daten.fehler);
    return jsonResponse(422, { error: daten.fehler, hint: HINWEIS_PROFIL });
  }
  return speichereFrisch(ctx, { profile: daten.profile, media: daten.media, source: 'apify' });
}

async function metaWeg(ctx, d, force) {
  const { pool, username } = ctx;

  // Fehlt im Pool das Profilbild, ist der Eintrag unvollstaendig: einmal bei
  // Meta nachfassen statt den lueckenhaften Cache weiterzureichen. Hat Meta
  // schon mal keins geliefert, haelt ig_image_failed_at weitere Versuche auf,
  // sonst kostet jeder Klick auf so einen Creator erneut Quota.
  const bildNachholen = !pool?.profile_image_url && !pool?.ig_image_failed_at;

  // Werte aus einer aelteren Rechenlogik sind nicht mehr vergleichbar (andere
  // Ausreisser-Regel, kein Feed-Filter). Der Pool liefert sie nicht weiter aus,
  // sondern holt einmalig frisch bei Meta - so aktualisiert sich der Bestand
  // beim naechsten Klick von selbst, ohne Massen-Refresh von Hand.
  const logikVeraltet = Number(pool?.ig_stats?.calc_version || 0) < CALC_VERSION;
  // Aeltere Pool-Staende haben keine Engagement-Rate und keine Reel-Kacheln.
  // Ein Klick holt sie einmal nach, danach reicht der Pool wieder.
  const profilUnvollstaendig = pool?.ig_stats && !Object.prototype.hasOwnProperty.call(pool.ig_stats, 'engagement_rate');

  // Creator schon im Pool: Werte uebernehmen statt Meta zu fragen. Erst ein
  // ausdruecklicher Refresh (force) holt neue Zahlen.
  if (pool?.ig_fetched_at && !force && !bildNachholen && !logikVeraltet && !profilUnvollstaendig
      && !dreissigerNachholen(pool)) {
    return poolAntwort(ctx, pool.profile_image_url
      ? null
      : 'kein Bild im Pool, letzter Versuch erfolglos (force erzwingt neuen Versuch)', false);
  }

  // Kontingent fast voll: veraltete Pool-Staende nicht mehr nachziehen und
  // unbekannte Creator ueber Apify holen. Der Fehlversuch bei Meta wuerde das
  // Fenster nur verlaengern.
  const decision = budgetDecision({ usage: ctx.echoedUsage, hasPool: !!pool?.ig_fetched_at, force });
  if (decision === 'pool') {
    return poolAntwort(ctx, 'Meta-Kontingent voll – Pool-Stand statt neuem Abruf', true);
  }
  if (decision === 'defer') {
    return metaVoll(ctx, d, { error: 'Meta-Kontingent voll' }, { markieren: false });
  }

  if (!d.env.META_ACCESS_TOKEN || !d.env.META_IG_USER_ID) {
    return jsonResponse(500, { error: 'Meta-Env fehlt (META_ACCESS_TOKEN / META_IG_USER_ID)' });
  }

  const res = await d.fetchProfileWithMedia(username, ctx.echoedUsage);
  if (res.ok) return speichereFrisch(ctx, { profile: res.profile, media: res.media, source: 'meta' });

  // Der Abruf lief nur wegen des fehlenden Bildes: die Zahlen im Pool sind
  // brauchbar, also lieber ohne Bild ausliefern als den Klick scheitern lassen
  if (bildNachholen && pool?.ig_fetched_at && !force) {
    console.warn(`⚠️ sourcing-instagram-stats: Bild-Nachzug @${username} fehlgeschlagen:`, res.error);
    return poolAntwort(ctx, `Bild-Nachzug fehlgeschlagen: ${res.error}`, res.rate_limited === true);
  }

  // Veraltete Rechnung sollte frisch geholt werden. Liegt Meta am Limit,
  // sind die vorhandenen Zahlen brauchbarer als ein kostenpflichtiger Apify-Lauf.
  if (res.rate_limited && pool?.ig_fetched_at && !force) {
    return poolAntwort(ctx, `Meta-Limit, Pool-Stand behalten: ${res.error}`, true);
  }

  if (res.rate_limited) return metaVoll(ctx, d, res, { markieren: true });

  await markiereFehler(ctx, res.error);
  return jsonResponse(502, {
    error: res.error,
    error_code: res.error_code,
    hint: res.error_code === 190
      ? 'META_ACCESS_TOKEN ist abgelaufen oder ungültig – neuen Long-Lived Token hinterlegen.'
      : 'Profil nicht via API abrufbar – kein Business-/Creator-Account oder Handle falsch.'
  });
}

function createHandler(deps = {}) {
  const d = { ...defaults, ...deps };

  return async (event) => {
    if (event.httpMethod !== 'POST') {
      return jsonResponse(405, { error: 'Method not allowed' });
    }
    const supabase = d.createSupabase();
    if (!supabase) {
      return jsonResponse(500, { error: 'Supabase-Env fehlt (SUPABASE_URL / SUPABASE_SERVICE_KEY)' });
    }

    const auth = await d.verifyAuth(event);
    if (!auth.user) {
      return jsonResponse(401, authErrorBody(auth));
    }

    let body;
    try {
      body = JSON.parse(event.body || '{}');
    } catch {
      return jsonResponse(400, { error: 'Ungültiger JSON-Body' });
    }

    const preview = body.preview === true;
    if (!preview && !body.item_id) {
      return jsonResponse(400, { error: 'item_id fehlt' });
    }
    if (preview && !String(body.link || '').trim()) {
      return jsonResponse(400, { error: 'link fehlt' });
    }
    const runs = body.aktion === 'apify-stand' ? gueltigeRuns(body.runs) : null;
    if (body.aktion === 'apify-stand' && !runs) {
      return jsonResponse(400, { error: 'runs fehlt oder ist ungültig' });
    }

    const geladen = await ladeItem(supabase, body, preview);
    if (geladen.antwort) return geladen.antwort;
    const { item } = geladen;

    const username = normalizeUsername(item.link_instagram);
    if (!isValidUsername(username)) {
      return jsonResponse(400, { error: 'Kein gültiger Instagram-Link in der Zeile hinterlegt' });
    }

    const { data: pool } = await supabase
      .from('sourcing_creator')
      .select('*')
      .eq('ig_username', username)
      .maybeSingle();

    const ctx = {
      supabase,
      item,
      itemId: preview ? undefined : body.item_id,
      preview,
      username,
      pool: pool || null,
      echoedUsage: sanitizeUsage(body.usage),
      authUserId: auth.user.id,
      storeImagePair: d.storeImagePair
    };

    if (runs) return apifyWeiter(ctx, d, runs);
    return metaWeg(ctx, d, body.force === true);
  };
}

exports.handler = createHandler();
exports.createHandler = createHandler;
