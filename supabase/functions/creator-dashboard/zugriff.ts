// Darf diese Sitzung die Kooperation sehen? Gemeinsamer erster Schritt aller Kooperations-Aktionen,
// auch für die Netlify-Functions (Upload, Download), die hier nachfragen statt die Sitzung selbst zu prüfen.

import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { creatorDesZugangs, sichtbareKooperationIds } from './daten.ts';
import type { Admin, CreatorKurz, DashboardKontext, ZugangRow } from './daten.ts';
import { VERTRAG_SPALTEN, vertragZustand, waehleVertrag } from './vertragAnsicht.ts';
import type { VertragRow } from './vertragAnsicht.ts';
import { lieferartVon } from './videoAnsicht.ts';

export interface KoopRow {
  id: string;
  name: string | null;
  creator_id: string;
  kampagne_id: string | null;
  briefing_id: string | null;
  content_deadline: string | null;
  videoanzahl: number | null;
  posting_datum: string | null;
  unternehmen: { firmenname: string | null } | null;
  briefing: { aktivierung_name: string | null; bereich: string | null; go_live: string | null } | null;
}

export const KOOP_SPALTEN = 'id, name, creator_id, kampagne_id, briefing_id, content_deadline, videoanzahl, posting_datum, '
  + 'unternehmen:unternehmen_id(firmenname), briefing:briefing_id(aktivierung_name, bereich, go_live)';

export const nichtSichtbar = (headers: Record<string, string>) =>
  jsonRes({ error: 'Diese Kooperation ist nicht (mehr) freigeschaltet.', nichtSichtbar: true }, 404, headers);

/** Kooperation samt Creator, wenn der Zugang sie sieht (freigeschaltet, nicht gesperrt). */
export async function sichtbareKooperation(
  admin: Admin,
  zugang: ZugangRow,
  koopId: string,
): Promise<{ koop: KoopRow; person: CreatorKurz } | null> {
  if (!istUuid(koopId)) return null;
  const { data } = await admin.from('kooperationen').select(KOOP_SPALTEN).eq('id', koopId).maybeSingle();
  const koop = data as unknown as KoopRow | null;
  if (!koop) return null;
  const person = (await creatorDesZugangs(admin, zugang)).find((c) => c.id === koop.creator_id);
  if (!person) return null;
  if (!(await sichtbareKooperationIds(admin, person.id)).includes(koopId)) return null;
  return { koop, person };
}

/** Der Vertrag, den der Creator zu dieser Kooperation sieht (über vertrag_kooperation). */
export async function vertragDerKooperation(admin: Admin, koopId: string): Promise<VertragRow | null> {
  const { data } = await admin
    .from('vertrag_kooperation')
    .select(`vertrag:vertrag_id(${VERTRAG_SPALTEN})`)
    .eq('kooperation_id', koopId);
  const liste = ((data ?? []) as unknown as { vertrag: VertragRow | null }[]).map((z) => z.vertrag).filter(Boolean) as VertragRow[];
  return waehleVertrag(liste);
}

/**
 * Für Netlify (Upload, Download): geprüfter Kontext ohne Inhalte.
 * Antwort: { kooperationId, creatorId, kampagneId, zugangId, name, creatorName, lieferart, rohmaterial,
 *           vertrag: { id, zustand } | null }
 */
export async function zugriff(ctx: DashboardKontext, zugang: ZugangRow, name: string): Promise<Response> {
  const treffer = await sichtbareKooperation(ctx.admin, zugang, String(ctx.body.kooperationId ?? ''));
  if (!treffer) return nichtSichtbar(ctx.headers);
  const vertrag = await vertragDerKooperation(ctx.admin, treffer.koop.id);
  return jsonRes({
    kooperationId: treffer.koop.id,
    creatorId: treffer.person.id,
    kampagneId: treffer.koop.kampagne_id,
    zugangId: zugang.id,
    name,
    creatorName: treffer.person.name,
    lieferart: lieferartVon(vertrag?.lieferung_art),
    rohmaterial: vertrag?.lieferung_art === 'rohmaterial' || vertrag?.rohmaterial_enthalten === true,
    vertrag: vertrag ? { id: vertrag.id, zustand: vertragZustand(vertrag) } : null,
  }, 200, ctx.headers);
}
