// Tab Rechnungen (PRD 3.7) und der Kontext, den Netlify zum Lesen und Einreichen braucht.
// Die Sperre kommt aus rechnung_sperren, derselben Funktion, die der Trigger nutzt.

import { jsonRes } from '../_shared/zugang/http.ts';
import { zugangName } from './daten.ts';
import type { Admin, CreatorKurz, DashboardKontext, ZugangRow } from './daten.ts';
import { nichtSichtbar, sichtbareKooperation, vertragDerKooperation } from './zugriff.ts';
import type { KoopRow } from './zugriff.ts';
import { gebuchterContent, vertragZustand } from './vertragAnsicht.ts';
import type { VertragRow } from './vertragAnsicht.ts';
import {
  gebuchterContentText, kanalHandle, rechnungsAngaben, rechnungZeile, sperreAnsicht, zahlungsTage,
} from './rechnungAnsicht.ts';
import type { RechnungRow } from './rechnungAnsicht.ts';

const RECHNUNG_SPALTEN = 'id, rechnung_nr, gestellt_am, nettobetrag, status, eingereicht_werte, zurueckgewiesen_grund, created_at';

interface VertragExtra {
  kunde_po_nummer: string | null;
  verguetung_netto: number | string | null;
  plattformen: string[] | null;
  influencer_agentur_vertreten: boolean | null;
  influencer_agentur_name: string | null;
  management: { firmenname: string | null } | null;
}

interface KoopExtra {
  unternehmen_id: string | null;
  kampagne: {
    unternehmen_id: string | null;
    auftrag_id: string | null;
    marke: { markenname: string | null } | null;
    auftrag: { po: string | null } | null;
  } | null;
}

export async function rechnungSperre(admin: Admin, koopId: string): Promise<string | null> {
  const { data, error } = await admin.rpc('rechnung_sperren', { p_kooperation_ids: [koopId] });
  if (error) throw new Error(`Rechnungssperre nicht lesbar: ${error.message}`);
  return ((data ?? []) as { sperre: string | null }[])[0]?.sperre ?? null;
}

/** Zurückgewiesene Rechnungen: da ist der Creator dran. */
export async function rechnungenDran(admin: Admin, koopId: string): Promise<number> {
  const { count } = await admin
    .from('rechnung')
    .select('id', { count: 'exact', head: true })
    .eq('kooperation_id', koopId)
    .eq('status', 'Zurückgewiesen');
  return count ?? 0;
}

function kanal(creator: { instagram?: string | null; tiktok?: string | null } | null, plattformen: string[] | null) {
  const nurTiktok = (plattformen ?? []).some((p) => /tiktok/i.test(p)) && !(plattformen ?? []).some((p) => /instagram/i.test(p));
  const reihenfolge = nurTiktok ? [creator?.tiktok, creator?.instagram] : [creator?.instagram, creator?.tiktok];
  for (const wert of reihenfolge) {
    const handle = kanalHandle(wert);
    if (handle) return handle;
  }
  return null;
}

async function agenturName(admin: Admin, zugang: ZugangRow, extra: VertragExtra | null): Promise<string | null> {
  if (zugang.art === 'management') return (await zugangName(admin, zugang)) || null;
  const name = extra?.management?.firmenname
    || (extra?.influencer_agentur_vertreten ? extra.influencer_agentur_name : null);
  return String(name ?? '').trim() || null;
}

/** Alles, was Tab und Einreichen brauchen, für eine schon geprüfte Kooperation. */
export async function rechnungKontextLaden(admin: Admin, zugang: ZugangRow, koop: KoopRow, person: CreatorKurz) {
  const vertrag: VertragRow | null = await vertragDerKooperation(admin, koop.id);
  const [sperre, extraRes, koopRes, creatorRes, listeRes] = await Promise.all([
    rechnungSperre(admin, koop.id),
    vertrag
      ? admin.from('vertraege').select(
        'kunde_po_nummer, verguetung_netto, plattformen, influencer_agentur_vertreten, influencer_agentur_name, '
          + 'management:management_id(firmenname)',
      ).eq('id', vertrag.id).maybeSingle()
      : Promise.resolve({ data: null }),
    admin.from('kooperationen').select(
      'unternehmen_id, kampagne:kampagne_id(unternehmen_id, auftrag_id, marke:marke_id(markenname), auftrag:auftrag_id(po))',
    ).eq('id', koop.id).maybeSingle(),
    admin.from('creator').select('instagram, tiktok').eq('id', koop.creator_id).maybeSingle(),
    admin.from('rechnung').select(RECHNUNG_SPALTEN)
      .eq('kooperation_id', koop.id).neq('rechnungstyp', 'contracting')
      .order('created_at', { ascending: false }),
  ]);
  const extra = extraRes.data as unknown as VertragExtra | null;
  const koopExtra = koopRes.data as unknown as KoopExtra | null;
  const brand = String(koopExtra?.kampagne?.marke?.markenname ?? '').trim() || null;
  const po = String(extra?.kunde_po_nummer || koopExtra?.kampagne?.auftrag?.po || '').trim() || null;
  const agentur = await agenturName(admin, zugang, extra);

  return {
    vertrag,
    sperre: sperreAnsicht(sperre, vertrag ? vertragZustand(vertrag) : null),
    angaben: rechnungsAngaben({
      brand,
      po,
      gebucht: vertrag ? gebuchterContentText(gebuchterContent(vertrag), vertrag.rohmaterial_enthalten === true) : null,
      kanal: kanal(creatorRes.data as { instagram?: string; tiktok?: string } | null, extra?.plattformen ?? null),
      agentur,
      creatorName: person.name,
    }),
    rechnungen: ((listeRes.data ?? []) as RechnungRow[]).map(rechnungZeile),
    zahlung: { tage: vertrag ? zahlungsTage(vertrag.zahlungsziel) : null },
    erwartet: {
      brand,
      po,
      verguetungNetto: extra?.verguetung_netto === null || extra?.verguetung_netto === undefined
        ? null : Number(extra.verguetung_netto),
    },
    ids: {
      unternehmenId: koopExtra?.unternehmen_id || koopExtra?.kampagne?.unternehmen_id || null,
      auftragId: koopExtra?.kampagne?.auftrag_id || null,
    },
  };
}

/** Tab Rechnungen: Sperre, Angaben zum Abschreiben, Liste, Zahlungsziel für die Fälligkeit. */
export async function rechnungen(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const k = await rechnungKontextLaden(ctx.admin, zugang, treffer.koop, treffer.person);
  return jsonRes({ sperre: k.sperre, angaben: k.angaben, rechnungen: k.rechnungen, zahlung: k.zahlung }, 200, ctx.headers);
}

/**
 * Für Netlify (Liky lesen, Einreichen): Sperre, Abgleichswerte und IDs der Rechnung.
 * Antwort: { kooperationId, zugangId, creatorId, kampagneId, creatorName, name, vertragId, sperre, erwartet,
 *           zahlung, unternehmenId, auftragId, rechnungen }
 */
export async function rechnungKontext(ctx: DashboardKontext, zugang: ZugangRow, name: string): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const k = await rechnungKontextLaden(ctx.admin, zugang, treffer.koop, treffer.person);
  return jsonRes({
    kooperationId: treffer.koop.id,
    zugangId: zugang.id,
    creatorId: treffer.person.id,
    kampagneId: treffer.koop.kampagne_id,
    creatorName: treffer.person.name,
    name,
    vertragId: k.vertrag?.id ?? null,
    sperre: k.sperre,
    erwartet: k.erwartet,
    zahlung: k.zahlung,
    unternehmenId: k.ids.unternehmenId,
    auftragId: k.ids.auftragId,
    rechnungen: k.rechnungen,
  }, 200, ctx.headers);
}
