// Öffentliche Aktionen ohne Sitzung: resolve (Kopfdaten der Einstiegsseite) und verify (Code → Sitzung).

import { hashCode, timingSafeEqual } from '../_shared/zugang/krypto.ts';
import { clientIp, jsonRes } from '../_shared/zugang/http.ts';
import { DASHBOARD_VERIFY, codeVersucheGesperrt, merkeVersuch, vergesseVersuch } from '../_shared/zugang/limit.ts';
import { zugangName } from './daten.ts';
import type { DashboardKontext, ZugangRow } from './daten.ts';
import { SITZUNG_TTL_SEC, signSitzung } from './sitzung.ts';

export async function resolveZugang(ctx: DashboardKontext, zugang: ZugangRow): Promise<Response> {
  return jsonRes({
    valid: true,
    art: zugang.art,
    name: await zugangName(ctx.admin, zugang),
  }, 200, ctx.headers);
}

/** „Zuletzt geöffnet“ im CRM: jedes Öffnen der Übersicht mit gültiger Sitzung zählt. */
export async function merkeBesuch(ctx: DashboardKontext, zugangId: string, name: string) {
  const jetzt = new Date().toISOString();
  await Promise.all([
    ctx.admin.from('dashboard_teilnehmer').update({ last_seen_at: jetzt }).eq('zugang_id', zugangId).eq('name', name),
    ctx.admin.from('dashboard_zugang').update({ last_access_at: jetzt }).eq('id', zugangId),
  ]);
}

async function merkeTeilnehmer(ctx: DashboardKontext, zugangId: string, name: string) {
  const jetzt = new Date().toISOString();
  await ctx.admin
    .from('dashboard_teilnehmer')
    .upsert({ zugang_id: zugangId, name, last_seen_at: jetzt }, { onConflict: 'zugang_id,name' });
  await ctx.admin.from('dashboard_zugang').update({ last_access_at: jetzt }).eq('id', zugangId);
}

export async function verifyZugang(ctx: DashboardKontext, zugang: ZugangRow, secret: string): Promise<Response> {
  const { body, admin, headers } = ctx;
  const code = String(body.code ?? '').replace(/\D/g, '');
  // Creator-Zugang: die Person steht fest. Management: der Besucher nennt seinen Namen.
  const name = zugang.art === 'creator'
    ? (await zugangName(admin, zugang)).slice(0, 80) || 'Creator'
    : String(body.name ?? '').trim();
  if (!/^\d{6}$/.test(code)) return jsonRes({ error: 'Bitte den 6-stelligen Code eingeben.' }, 400, headers);
  if (name.length < 2 || name.length > 80) {
    return jsonRes({ error: 'Bitte deinen Namen eingeben (2–80 Zeichen).' }, 400, headers);
  }

  const ip = clientIp(ctx.req) || 'unknown';
  if (await codeVersucheGesperrt(admin, DASHBOARD_VERIFY, zugang.id, ip)) {
    return jsonRes({ error: 'Zu viele Versuche. Bitte 15 Minuten warten.', zuVieleVersuche: true }, 429, headers);
  }
  const versuchId = await merkeVersuch(admin, DASHBOARD_VERIFY, zugang.id, ip);

  const incoming = await hashCode('dashboard-code', code, secret);
  if (!timingSafeEqual(incoming, String(zugang.code_hash))) {
    return jsonRes({ error: 'Der Code stimmt nicht. Bitte prüfe ihn und versuche es erneut.' }, 403, headers);
  }
  await vergesseVersuch(admin, DASHBOARD_VERIFY, versuchId);
  await merkeTeilnehmer(ctx, zugang.id, name);

  return jsonRes({
    success: true,
    sitzung: await signSitzung(zugang.id, name, secret),
    name,
    ablaufSekunden: SITZUNG_TTL_SEC,
  }, 200, headers);
}
