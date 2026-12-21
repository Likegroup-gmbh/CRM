// Tab Insights (PRD 3.6): Content-Stücke mit ihren Posts aus kooperation_post. Gespeichert wird
// über Netlify (dashboard-insights), weil dort Link-Abruf und KI-Lauf der Auswertung liegen.

import { jsonRes } from '../_shared/zugang/http.ts';
import type { Admin, DashboardKontext, ZugangRow } from './daten.ts';
import { nichtSichtbar, sichtbareKooperation } from './zugriff.ts';
import type { KoopRow } from './zugriff.ts';
import { insightZeile, insightsDran, insightsErwartet } from './insightsAnsicht.ts';
import type { InsightPost, InsightStueck, InsightZeile } from './insightsAnsicht.ts';

const STUECK_SPALTEN = 'id, position, titel, thema, video_name, content_format, posting_datum';
const POST_SPALTEN = 'id, video_id, link, status, screenshot_pfade, dashboard_eingereicht_at, updated_at';
const BUCKET = 'post-screenshots';

/** Größen der Screenshots je Ordner {kampagne_id}/{post_id} (eine Abfrage je Post mit Bildern). */
async function screenshotGroessen(admin: Admin, posts: InsightPost[]): Promise<Map<string, number>> {
  const groessen = new Map<string, number>();
  const ordner = [...new Set(posts.flatMap((p) => (p.screenshot_pfade || []).map((pf) => pf.slice(0, pf.lastIndexOf('/')))))];
  await Promise.all(ordner.map(async (o) => {
    const { data } = await admin.storage.from(BUCKET).list(o, { limit: 100 });
    (data ?? []).forEach((f) => {
      const groesse = Number((f.metadata as Record<string, unknown> | null)?.size);
      if (Number.isFinite(groesse)) groessen.set(`${o}/${f.name}`, groesse);
    });
  }));
  return groessen;
}

async function ladeZeilen(admin: Admin, koop: KoopRow, { groessen = false } = {}): Promise<InsightZeile[]> {
  const { data: sRows } = await admin.from('kooperation_videos').select(STUECK_SPALTEN)
    .eq('kooperation_id', koop.id).order('position', { ascending: true });
  const stuecke = (sRows ?? []) as InsightStueck[];
  if (!stuecke.length) return [];
  const { data: pRows } = await admin.from('kooperation_post').select(POST_SPALTEN)
    .eq('kooperation_id', koop.id).not('video_id', 'is', null);
  const posts = (pRows ?? []) as InsightPost[];
  const kontext = {
    postingFallback: koop.posting_datum || koop.briefing?.go_live || null,
    groessen: groessen ? await screenshotGroessen(admin, posts) : new Map<string, number>(),
  };
  return stuecke.map((s) => insightZeile(s, posts.filter((p) => p.video_id === s.id), kontext));
}

const heute = () => new Date().toISOString().slice(0, 10);

/** null: kein Tab (Paid-Linie oder keine Content-Stücke), sonst die Zahl am Tab. */
export async function insightsTab(admin: Admin, koop: KoopRow): Promise<number | null> {
  if (!insightsErwartet(koop.briefing?.bereich)) return null;
  const zeilen = await ladeZeilen(admin, koop);
  return zeilen.length ? insightsDran(zeilen, heute()) : null;
}

export async function insights(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer || !insightsErwartet(treffer.koop.briefing?.bereich)) return nichtSichtbar(ctx.headers);
  const zeilen = await ladeZeilen(ctx.admin, treffer.koop, { groessen: true });
  return jsonRes({
    stuecke: zeilen,
    bestaetigt: zeilen.filter((z) => z.zustand === 'bestaetigt').length,
  }, 200, ctx.headers);
}
