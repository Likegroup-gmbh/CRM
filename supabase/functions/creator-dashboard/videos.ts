// Tab Videos: lädt Content-Stücke, die Dashboard-Dateien des Creators und die Rückmeldungen
// des Teams. Die Zustände rechnet videoAnsicht.ts.

import { jsonRes } from '../_shared/zugang/http.ts';
import type { Admin, DashboardKontext, ZugangRow } from './daten.ts';
import { nichtSichtbar, sichtbareKooperation, vertragDerKooperation } from './zugriff.ts';
import type { KoopRow } from './zugriff.ts';
import type { VertragRow } from './vertragAnsicht.ts';
import { DRAN, lieferartVon, rohAnsicht, stueckAnsicht } from './videoAnsicht.ts';
import type { Datei, DateiArt, Rueckmeldung, VideoRow } from './videoAnsicht.ts';

const VIDEO_SPALTEN = 'id, position, titel, thema, video_name, content_format, content_art, content_deadline, posting_datum, freigabe';
const DATEI_SPALTEN = 'id, video_id, file_name, file_size, created_at, sichtung';

type Zeile = Record<string, unknown>;

const datei = (art: DateiArt, z: Zeile): Datei => ({
  id: String(z.id),
  art,
  videoId: (z.video_id as string | null) ?? null,
  name: String(z.file_name ?? ''),
  original: (z.original_name as string | null) ?? null,
  groesse: (z.file_size as number | null) ?? null,
  am: String(z.created_at ?? ''),
  sichtung: (z.sichtung as Datei['sichtung']) ?? null,
  version: Number(z.version_number) || 1,
  ersetzenGrund: (z.ersetzen_grund as string | null) ?? null,
  bezeichnung: (z.bezeichnung as string | null) ?? null,
  laufnummer: (z.laufnummer as number | null) ?? null,
});

export interface VideoDaten {
  videos: VideoRow[];
  dateien: Datei[];
  rueckmeldungen: Rueckmeldung[];
}

/** Content-Stücke mit den Dashboard-Dateien des Creators (sichtung gesetzt) und den Rückmeldungen. */
export async function ladeVideoDaten(admin: Admin, koopId: string): Promise<VideoDaten> {
  const { data: vRows } = await admin.from('kooperation_videos').select(VIDEO_SPALTEN)
    .eq('kooperation_id', koopId).order('position', { ascending: true });
  const videos = (vRows ?? []) as VideoRow[];
  const ids = videos.map((v) => v.id);
  if (!ids.length) return { videos, dateien: [], rueckmeldungen: [] };

  const [video, story, bilder, roh, rms] = await Promise.all([
    admin.from('kooperation_video_asset').select(`${DATEI_SPALTEN}, version_number`).in('video_id', ids).not('sichtung', 'is', null),
    admin.from('kooperation_story_asset').select(`${DATEI_SPALTEN}, version_number`).in('video_id', ids).not('sichtung', 'is', null),
    admin.from('kooperation_bilder_asset').select(`${DATEI_SPALTEN}, version_number`).in('video_id', ids).not('sichtung', 'is', null),
    admin.from('kooperation_rohmaterial_asset')
      .select(`${DATEI_SPALTEN}, raw_cut, original_name, bezeichnung, laufnummer, ersetzen_grund`)
      .eq('kooperation_id', koopId).not('sichtung', 'is', null),
    admin.from('kooperation_video_rueckmeldung').select('video_id, art, text, ueberarbeitung, created_at').in('video_id', ids),
  ]);

  const dateien: Datei[] = [
    ...((video.data ?? []) as Zeile[]).map((z) => datei('video', z)),
    ...((story.data ?? []) as Zeile[]).map((z) => datei('story', z)),
    ...((bilder.data ?? []) as Zeile[]).map((z) => datei('still', z)),
    ...((roh.data ?? []) as Zeile[]).map((z) => datei(z.raw_cut ? 'rawcut' : 'roh', z)),
  ];
  const rueckmeldungen = ((rms.data ?? []) as Zeile[]).map((z) => ({
    videoId: String(z.video_id),
    art: z.art as Rueckmeldung['art'],
    text: String(z.text ?? ''),
    ueberarbeitung: z.ueberarbeitung === true,
    am: String(z.created_at ?? ''),
  }));
  return { videos, dateien, rueckmeldungen };
}

export function videoAnsicht(daten: VideoDaten, koop: KoopRow, vertrag: VertragRow | null) {
  const lieferart = lieferartVon(vertrag?.lieferung_art);
  const contentAbgabe = vertrag?.content_deadline || koop.content_deadline || null;
  const stuecke = daten.videos.map((v) => stueckAnsicht(
    lieferart,
    v,
    daten.dateien.filter((d) => d.videoId === v.id),
    daten.rueckmeldungen.filter((r) => r.videoId === v.id),
    contentAbgabe,
  ));
  const videoMap = new Map(daten.videos.map((v) => [v.id, v]));
  const roh = daten.dateien.filter((d) => d.art === 'roh').sort((a, b) => b.am.localeCompare(a.am));
  return {
    lieferart,
    rohmaterialEnthalten: vertrag?.rohmaterial_enthalten === true,
    rohmaterialBereich: lieferart === 'rohmaterial' || vertrag?.rohmaterial_enthalten === true,
    korrekturschleifen: vertrag?.korrekturschleifen ?? null,
    stuecke,
    rohmaterial: roh.map((d) => rohAnsicht(d, videoMap)),
  };
}

/** Zahl am Tab: Content-Stücke, bei denen der Creator dran ist. */
export async function videosDran(admin: Admin, koop: KoopRow, vertrag: VertragRow | null): Promise<number | null> {
  const daten = await ladeVideoDaten(admin, koop.id);
  if (!daten.videos.length) return null;
  return videoAnsicht(daten, koop, vertrag).stuecke.filter((s) => DRAN.includes(s.zustand)).length;
}

export async function videos(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const [daten, vertrag] = await Promise.all([
    ladeVideoDaten(ctx.admin, treffer.koop.id),
    vertragDerKooperation(ctx.admin, treffer.koop.id),
  ]);
  return jsonRes({ creatorName: treffer.person.name, ...videoAnsicht(daten, treffer.koop, vertrag) }, 200, ctx.headers);
}
