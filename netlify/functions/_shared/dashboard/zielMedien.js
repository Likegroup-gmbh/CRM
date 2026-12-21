// _shared/dashboard/zielMedien.js
// Upload-Ziele des Tabs Videos: video (fertig geschnitten), rawcut, bilder, story, rohmaterial.
// Jede Datei landet "in_sichtung": Kunde und Gast sehen sie erst, wenn das Team sie annimmt.
//  - Video, Bilder, Story: Videos/Video_N/Feedbackschleife_K, Name wie hochgeladen.
//  - Raw Cut, Rohmaterial: Rohmaterial/<Creator>/Video_N (ohne Stück direkt im Creator-Ordner),
//    Name Creator_Video-N_Bezeichnung_NN, der Originalname bleibt in original_name.

const { istUuid } = require('../ablage/konfig');
const { AblageFehler } = require('../ablage/http');
const { fachSpalten, upsert } = require('../ablage/asset');
const { ladeKooperation } = require('../ablage/kooperation');
const { dateiname, MAX_PFAD } = require('../ablage/pfad');
const { sessionEroeffnen } = require('../ablage/schreiben-session');
const R = require('./medienRegeln');

const LINK_SPALTE = { video: 'folder_url', story: 'story_folder_url' };

const fehler = (status, text, code) => new AblageFehler(status, text, code);

async function ladeVideo(supabase, z, videoId) {
  if (!istUuid(videoId)) return null;
  const { data, error } = await supabase.from('kooperation_videos')
    .select('id, kooperation_id, position, freigabe').eq('id', videoId).maybeSingle();
  if (error) throw error;
  return data && data.kooperation_id === z.kooperationId ? data : null;
}

async function ladeRueckmeldungen(supabase, videoId) {
  const { data, error } = await supabase.from('kooperation_video_rueckmeldung')
    .select('art, ueberarbeitung, created_at').eq('video_id', videoId);
  if (error) throw error;
  return data || [];
}

async function hauptDateien(supabase, ziel, videoId) {
  const q = ziel === 'video'
    ? supabase.from('kooperation_video_asset').select('sichtung, created_at').eq('video_id', videoId)
    : supabase.from('kooperation_rohmaterial_asset').select('sichtung, created_at').eq('video_id', videoId).eq('raw_cut', true);
  const { data, error } = await q.not('sichtung', 'is', null);
  if (error) throw error;
  return data || [];
}

/** Erster Story-Slot des Videos ohne Datei in dieser Schleife, sonst ein neuer Slot. */
async function storySlot(supabase, videoId, version) {
  const [{ data: slots, error: sErr }, { data: belegt, error: bErr }] = await Promise.all([
    supabase.from('kooperation_story').select('id, slot_index').eq('video_id', videoId).order('slot_index', { ascending: true }),
    supabase.from('kooperation_story_asset').select('story_id').eq('video_id', videoId).eq('version_number', version).eq('is_final', false),
  ]);
  if (sErr || bErr) throw sErr || bErr;
  const voll = new Set((belegt || []).map((b) => b.story_id));
  const frei = (slots || []).find((s) => !voll.has(s.id));
  if (frei) return frei.id;
  const n = 1 + (slots || []).reduce((m, s) => Math.max(m, Number(s.slot_index) || 0), 0);
  const { data, error } = await supabase.from('kooperation_story')
    .insert({ video_id: videoId, slot_index: n, slot_name: `Story ${n}` }).select('id').single();
  if (error) throw error;
  return data.id;
}

async function rohZeilen(supabase, koopId) {
  const { data, error } = await supabase.from('kooperation_rohmaterial_asset')
    .select('video_id, bezeichnung, laufnummer').eq('kooperation_id', koopId);
  if (error) throw error;
  return data || [];
}

async function pruefeZiel(supabase, z, body, regel) {
  if (regel.lieferart && z.lieferart !== regel.lieferart) {
    throw fehler(409, 'Diese Abgabe gehört nicht zu deiner Lieferart.', 'falsche_lieferart');
  }
  if (body.ziel === 'rohmaterial' && !z.rohmaterial) throw fehler(409, 'Rohmaterial ist hier nicht vereinbart.', 'ohne_rohmaterial');
  const video = body.videoId ? await ladeVideo(supabase, z, body.videoId) : null;
  if (body.videoId && !video) throw fehler(404, 'Content-Stück nicht gefunden', 'ohne_video');
  if (!video && body.ziel !== 'rohmaterial') throw fehler(400, 'Bitte wähle ein Content-Stück.', 'ohne_video');
  if (video?.freigabe && body.ziel !== 'rohmaterial') throw fehler(409, 'Dieses Content-Stück ist schon freigegeben.', 'freigegeben');
  const rms = video ? await ladeRueckmeldungen(supabase, video.id) : [];
  if (regel.haupt) {
    const sperre = R.hauptSperre(await hauptDateien(supabase, body.ziel, video.id), rms);
    if (sperre) throw fehler(409, sperre, 'gesperrt');
  }
  return { video, rms };
}

async function rohZiel({ supabase, ablage, z, body, koop, video, name }) {
  const { ordner: roh } = await ablage.ordner.zielOrdner({ typ: 'roh', kooperation_id: z.kooperationId }, { koop });
  let ordner = z.creatorName ? await ablage.ordner.rohUnterordner(roh, z.creatorName) : roh;
  if (video) ordner = await ablage.ordner.rohUnterordner(ordner, `Video_${video.position || 1}`);
  const rawCut = body.ziel === 'rawcut';
  const bezeichnung = rawCut ? 'Raw Cut' : String(body.bezeichnung || '').trim().slice(0, 60) || null;
  const laufnummer = R.naechsteLaufnummer(await rohZeilen(supabase, z.kooperationId), video?.id || null, bezeichnung);
  return {
    ctx: { typ: 'roh', kooperation_id: z.kooperationId },
    ordner,
    link: roh,
    wunschName: `${R.rohName(z.creatorName, video?.position || null, bezeichnung, laufnummer)}.${name.ext}`,
    extra: { video_id: video?.id || null, raw_cut: rawCut, bezeichnung, laufnummer, original_name: name.name.slice(0, 255) },
  };
}

async function medienZiel({ supabase, ablage, regel, koop, video, rms, z, name }) {
  const version = R.schleifeVon(rms);
  const ctx = {
    typ: regel.typ,
    kooperation_id: z.kooperationId,
    kooperation_video_id: video.id,
    story_id: regel.typ === 'story' ? await storySlot(supabase, video.id, version) : null,
    version_number: version,
    is_final: false,
    variant_name: null,
  };
  const { ordner, link } = await ablage.ordner.zielOrdner(ctx, { koop });
  return { ctx, ordner, link, wunschName: name.name, extra: {} };
}

async function start({ supabase, ablage, z, body }) {
  const regel = R.ZIEL[body.ziel];
  if (!regel) throw fehler(400, 'Unbekanntes Upload-Ziel');
  const datei = R.pruefeDatei(regel, body);
  const { video, rms } = await pruefeZiel(supabase, z, body, regel);
  const koop = await ladeKooperation(supabase, z.kooperationId);
  if (!koop) throw fehler(404, 'Kooperation nicht gefunden');

  const a = { supabase, ablage, regel, koop, video, rms, z, body, name: datei };
  const ziel = regel.typ === 'roh' ? await rohZiel(a) : await medienZiel(a);
  const max = Math.max(20, Math.min(100, MAX_PFAD - 60 - String(ziel.ordner.pfad || '').length));
  const name = dateiname(ziel.wunschName, max) || `datei.${datei.ext}`;
  const linkUrl = ziel.link ? (await ablage.sp.item(ziel.link.item_id, 'id,webUrl'))?.webUrl || null : null;

  return sessionEroeffnen({ supabase, sp: ablage.sp, driveId: ablage.sp.driveId }, {
    benutzer: { id: null },
    typ: regel.typ,
    ordner: ziel.ordner,
    name,
    groesse: datei.groesse,
    kontext: {
      ...ziel.ctx,
      ordner_pfad: ziel.ordner.pfad,
      link_item_id: ziel.link?.item_id || ziel.ordner.item_id,
      link_url: linkUrl,
      asset_extra: { ...ziel.extra, sichtung: 'in_sichtung' },
      dashboard: { ziel: body.ziel, zugang_id: z.zugangId, kooperation_id: z.kooperationId },
    },
  });
}

/** Nach dem Commit: Asset-Zeile in Sichtung schreiben. */
async function fertig({ supabase, up, commit, jetzt = () => new Date() }) {
  const k = up.kontext || {};
  const werte = {
    ablage: commit.ablage,
    drive_id: commit.drive_id,
    item_id: commit.item_id,
    etag: commit.etag,
    ctag: commit.ctag,
    file_url: commit.file_url,
    file_path: commit.file_path,
    file_name: commit.file_name,
    file_size: commit.file_size,
    breite: commit.breite,
    hoehe: commit.hoehe,
    ...fachSpalten(k.typ, { ...k, folder_url: commit.folder_url }),
    ...(k.asset_extra || {}),
  };
  const { row } = await upsert(supabase, k.typ, werte, { uploadedBy: null, jetzt: jetzt().toISOString() });
  const spalte = LINK_SPALTE[k.typ];
  if (spalte && k.link_url && k.kooperation_video_id) {
    await supabase.from('kooperation_videos').update({ [spalte]: k.link_url }).eq('id', k.kooperation_video_id);
  }
  return { id: row.id, datei: { name: row.original_name || row.file_name }, sichtung: row.sichtung };
}

module.exports = { start, fertig, storySlot };
