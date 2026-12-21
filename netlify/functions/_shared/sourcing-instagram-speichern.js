// Schreib-Wege fuer sourcing-instagram-stats: Pool-Stand in die Zeile kopieren, frischen Abruf
// (Meta oder Apify) in Pool und Zeile schreiben, Fehlversuch vermerken.
// ctx: { supabase, item, itemId, preview, username, pool, echoedUsage, authUserId, storeImagePair }

const { getLastUsage } = require('./instagram-graph');
const { engagementFuerProfil, kartenPosts } = require('./instagram-engagement');
const { computeInstagramCpm } = require('./instagram-cpm');
const {
  jsonResponse,
  statsFromPool,
  emitCpmDebug,
  buildItemUpdate,
  vorschauAntwort,
  resolveBenutzerId,
  speicherePostBilder,
  bauePoolRecord
} = require('./sourcing-instagram-apply');

/** meta_usage an die Response, damit der naechste Creator das Kontingent kennt. */
function withUsage(statusCode, body, echoedUsage) {
  const usage = getLastUsage() || echoedUsage || null;
  return jsonResponse(statusCode, usage ? { ...body, meta_usage: usage } : body);
}

async function schreibeZeile(ctx, poolRow) {
  return ctx.supabase
    .from('creator_auswahl_items')
    .update(buildItemUpdate(poolRow, ctx.item))
    .eq('id', ctx.itemId)
    .select()
    .single();
}

/**
 * Pool-Stand in die Zeile kopieren und ausliefern: Pool-Treffer, volles Kontingent oder
 * gescheiterter Bild-Nachzug.
 */
async function poolAntwort(ctx, imageError, rateLimited) {
  const { pool, item, itemId, username } = ctx;
  if (ctx.preview) return vorschauAntwort(pool, item, { username, source: 'pool' });

  const { data: updated, error } = await schreibeZeile(ctx, pool);
  if (error) {
    return jsonResponse(500, { error: `Speichern fehlgeschlagen: ${error.message}` });
  }

  const debug = emitCpmDebug(username, statsFromPool(pool), {
    source: 'pool',
    pool_fetched_at: pool.ig_fetched_at,
    follower: pool.follower_instagram,
    image_error: imageError
  });

  return withUsage(200, {
    ok: true,
    item_id: itemId,
    username,
    source: 'pool',
    ...(rateLimited ? { rate_limited: true } : {}),
    pool_fetched_at: pool.ig_fetched_at,
    item: updated,
    stats: {
      views_12: pool.ig_views_12,
      views_30: pool.ig_views_30
    },
    ...(debug ? { debug } : {})
  }, ctx.echoedUsage);
}

/**
 * Fehler an Zeile und Pool vermerken, damit ein abgelaufenes Profil nicht in jeder Liste
 * erneut probiert werden muss.
 */
async function markiereFehler(ctx, fehler) {
  const jetzt = new Date().toISOString();
  if (!ctx.preview) {
    await ctx.supabase
      .from('creator_auswahl_items')
      .update({ ig_fetch_error: fehler, ig_fetched_at: jetzt })
      .eq('id', ctx.itemId);
  }
  if (ctx.pool) {
    await ctx.supabase
      .from('sourcing_creator')
      .update({ ig_fetch_error: fehler, updated_at: jetzt })
      .eq('id', ctx.pool.id);
  }
}

/**
 * Frischen Abruf rechnen, Bilder sichern, Pool upserten und die Zeile schreiben.
 * profile und media haben die Form von Business Discovery, egal ob Meta oder Apify geliefert hat.
 * @param {'meta'|'apify'} source
 */
async function speichereFrisch(ctx, { profile: p, media, source }) {
  const { supabase, username, pool, item, itemId } = ctx;
  const stats = computeInstagramCpm(media);
  const engagement = engagementFuerProfil(media, p.followers_count);
  const karten = kartenPosts(media, engagement.trialIds, !!stats.trial_gate?.aktiv);

  // Pfad haengt am Handle, nicht an der Zeile: so liegt das Bildpaar pro
  // Creator nur einmal im Storage und Pool-Treffer kommen ohne Meta an ein Bild.
  // Die Kacheln laufen parallel zum Profilbild.
  const jetzt = new Date().toISOString();
  const [bild, mapPost] = await Promise.all([
    ctx.storeImagePair(supabase, p.profile_picture_url, `sourcing/pool/${username}/profil`),
    speicherePostBilder(supabase, username, karten.anzeige)
  ]);
  const { poolRecord, bildFehler } = bauePoolRecord({
    username, profile: p, stats, engagement, karten, mapPost, bild, pool, item, jetzt, quelle: source
  });
  if (bildFehler) {
    console.warn(`⚠️ sourcing-instagram-stats: Profilbild @${username} fehlt:`, bildFehler);
  }

  if (!pool) {
    poolRecord.created_by = await resolveBenutzerId(supabase, ctx.authUserId);
  }

  const { data: poolRow, error: poolError } = await supabase
    .from('sourcing_creator')
    .upsert(poolRecord, { onConflict: 'ig_username' })
    .select()
    .single();
  if (poolError) {
    return jsonResponse(500, { error: `Creator-Pool konnte nicht geschrieben werden: ${poolError.message}` });
  }

  if (ctx.preview) return vorschauAntwort(poolRow, item, { username, source });

  const { data: updated, error: updateError } = await schreibeZeile(ctx, poolRow);
  if (updateError) {
    return jsonResponse(500, { error: `Speichern fehlgeschlagen: ${updateError.message}` });
  }

  const debug = emitCpmDebug(username, stats, {
    source,
    pool_fetched_at: poolRow.ig_fetched_at,
    follower: p.followers_count ?? null,
    media_total: media.length,
    image_error: bildFehler
  });

  return withUsage(200, {
    ok: true,
    item_id: itemId,
    username,
    source,
    pool_fetched_at: poolRow.ig_fetched_at,
    item: updated,
    stats: {
      views_12: stats.views_12,
      views_30: stats.views_30,
      videos_available: stats.videos_available,
      skipped_too_recent: stats.skipped_too_recent,
      skipped_ads: stats.skipped_ads,
      skipped_trials: stats.skipped_trials
    },
    ...(debug ? { debug } : {})
  }, ctx.echoedUsage);
}

module.exports = {
  withUsage,
  poolAntwort,
  markiereFehler,
  speichereFrisch
};
