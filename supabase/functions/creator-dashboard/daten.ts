// Dashboard-Zugang laden, Sperrgründe, welche Creator ein Zugang sieht.

import type { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import type { Staff } from '../_shared/zugang/staff.ts';

export type Admin = ReturnType<typeof createClient>;

export interface DashboardKontext {
  req: Request;
  body: Record<string, unknown>;
  admin: Admin;
  headers: Record<string, string>;
  action: string;
  secret: string | null;
  origin: string;
}

export interface DashboardStaffKontext extends DashboardKontext {
  secret: string;
  staff: Staff;
}

export interface ZugangRow {
  id: string;
  token: string;
  code_hash: string;
  art: 'creator' | 'management';
  creator_id: string | null;
  management_id: string | null;
  revoked_at: string | null;
}

export const ZUGANG_SPALTEN = 'id, token, code_hash, art, creator_id, management_id, revoked_at';

export async function ladeZugang(admin: Admin, token: string): Promise<ZugangRow | null> {
  if (!/^[0-9a-f]{48}$/i.test(token)) return null;
  const { data } = await admin.from('dashboard_zugang').select(ZUGANG_SPALTEN).eq('token', token).maybeSingle();
  return (data as ZugangRow | null) ?? null;
}

export function creatorName(c: { vorname?: string | null; nachname?: string | null } | null): string {
  return [c?.vorname, c?.nachname].map((s) => String(s ?? '').trim()).filter(Boolean).join(' ');
}

/** Name im Kopf der Einstiegsseite: der Creator oder die Firma des Managements. */
export async function zugangName(admin: Admin, z: ZugangRow): Promise<string> {
  if (z.art === 'creator') {
    const { data } = await admin.from('creator').select('vorname, nachname').eq('id', z.creator_id).maybeSingle();
    return creatorName(data as { vorname: string; nachname: string } | null);
  }
  const { data } = await admin.from('management').select('firmenname').eq('id', z.management_id).maybeSingle();
  return String((data as { firmenname?: string } | null)?.firmenname ?? '').trim();
}

export interface CreatorKurz {
  id: string;
  name: string;
}

/** Creator, deren Dashboard dieser Zugang öffnet: der eigene oder alle mit aktiver Management-Zuordnung. */
export async function creatorDesZugangs(admin: Admin, z: ZugangRow): Promise<CreatorKurz[]> {
  let ids: string[] = [];
  if (z.art === 'creator' && z.creator_id) {
    ids = [z.creator_id];
  } else if (z.management_id) {
    const { data } = await admin
      .from('creator_management')
      .select('creator_id')
      .eq('management_id', z.management_id)
      .eq('ist_aktiv', true);
    ids = [...new Set(((data ?? []) as { creator_id: string }[]).map((r) => r.creator_id).filter(Boolean))];
  }
  if (!ids.length) return [];
  const { data: creator } = await admin.from('creator').select('id, vorname, nachname').in('id', ids);
  return ((creator ?? []) as { id: string; vorname: string; nachname: string }[])
    .map((c) => ({ id: c.id, name: creatorName(c) || 'Creator' }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

/** Der gewünschte Creator, sonst der erste des Zugangs. */
export function waehleCreator(liste: CreatorKurz[], gewuenscht: unknown): CreatorKurz | null {
  const id = String(gewuenscht ?? '');
  return liste.find((c) => c.id === id) ?? liste[0] ?? null;
}

/** Freigeschaltete, nicht gesperrte Kooperationen eines Creators. */
export async function sichtbareKooperationIds(admin: Admin, creatorId: string): Promise<string[]> {
  const { data: koops } = await admin.from('kooperationen').select('id').eq('creator_id', creatorId);
  const alle = ((koops ?? []) as { id: string }[]).map((k) => k.id);
  if (!alle.length) return [];
  const { data } = await admin
    .from('dashboard_kooperation')
    .select('kooperation_id')
    .in('kooperation_id', alle)
    .is('gesperrt_am', null);
  return ((data ?? []) as { kooperation_id: string }[]).map((r) => r.kooperation_id);
}
