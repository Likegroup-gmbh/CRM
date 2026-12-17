// Staff-Aktionen an bestehenden Zugängen und die Empfänger-Vorschau plan.
// rotate_code beendet alte Gast-Sitzungen (session_version + 1), rotate_link ersetzt den Link
// eines Link-Zugangs, add_code macht aus einem Link-Zugang einen Code-Zugang mit demselben Link,
// get_link liefert den Link eines Zugangs erneut (zum Kopieren), solange er abrufbar ist.

import { EMAIL_REGEX } from '../_shared/mail.ts';
import { classifyShareEmails } from '../_shared/share-recipients.ts';
import { generateCode, generateToken, hashCode, hashToken } from '../_shared/zugang/krypto.ts';
import { abrufbarerToken, verschluesselToken } from '../_shared/zugang/linkSpeicher.ts';
import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { pruefeZugang } from '../_shared/zugang/zugangsarten.ts';
import { ENTITY_CONFIG, parseEmails, zugangsLink } from './support.ts';
import type { StaffKontext } from './support.ts';
import { resend } from './versenden.ts';

export const SHARE_AKTIONEN = ['rotate_code', 'rotate_link', 'add_code', 'get_link', 'revoke', 'update', 'participants', 'resend'];
const MIT_SECRET = ['rotate_code', 'rotate_link', 'add_code', 'get_link'];

interface VerwaltZeile {
  id: string;
  entity_type: string;
  zugangsart: string;
  rechte: string;
  session_version: number;
}

async function plan(ctx: StaffKontext): Promise<Response> {
  const entityType = String(ctx.body.entityType ?? '');
  const entityId = String(ctx.body.entityId ?? '');
  if (!ENTITY_CONFIG[entityType]) return jsonRes({ error: 'Ungültiger Listen-Typ.' }, 400, ctx.headers);
  if (entityType !== 'skript_paket' && !istUuid(entityId)) {
    return jsonRes({ error: 'Ungültige Listen-ID.' }, 400, ctx.headers);
  }
  try {
    const ergebnis = await classifyShareEmails(ctx.admin, parseEmails(ctx.body.emails), entityType, entityId);
    return jsonRes({ plan: ergebnis }, 200, ctx.headers);
  } catch (err) {
    console.error('Empfänger-Aufteilung fehlgeschlagen:', err);
    return jsonRes({ error: 'Empfänger konnten nicht geprüft werden.' }, 500, ctx.headers);
  }
}

async function ladeZeile(ctx: StaffKontext, shareId: string): Promise<VerwaltZeile | Response> {
  const { data, error } = await ctx.admin
    .from('list_shares')
    .select('id, entity_type, zugangsart, rechte, session_version, revoked_at')
    .eq('id', shareId)
    .maybeSingle();
  if (error) return jsonRes({ error: 'Fehler beim Laden.' }, 500, ctx.headers);
  if (!data || data.revoked_at) return jsonRes({ error: 'Zugang nicht gefunden.' }, 404, ctx.headers);
  return data as VerwaltZeile;
}

/** Neuer Code und neue Sitzungs-Version: bereits angemeldete Gäste müssen den neuen Code eingeben. */
async function rotateCode(ctx: StaffKontext, share: VerwaltZeile, secret: string): Promise<Response> {
  if (share.zugangsart !== 'code') return jsonRes({ error: 'Dieser Zugang hat keinen Code.' }, 400, ctx.headers);
  const code = generateCode();
  const { data, error } = await ctx.admin
    .from('list_shares')
    .update({ code_hash: await hashCode('share-code', code, secret), session_version: share.session_version + 1 })
    .eq('id', share.id)
    .eq('session_version', share.session_version)
    .select('id');
  if (error || !data?.length) return jsonRes({ error: 'Code konnte nicht erneuert werden.' }, 500, ctx.headers);
  return jsonRes({ success: true, code }, 200, ctx.headers);
}

/** Der alte Link wird sofort ungültig. Der neue steht in der Antwort und bleibt über get_link abrufbar. */
async function rotateLink(ctx: StaffKontext, share: VerwaltZeile, secret: string): Promise<Response> {
  if (share.zugangsart !== 'link') return jsonRes({ error: 'Nur für Zugänge ohne Code.' }, 400, ctx.headers);
  const token = generateToken();
  const { error } = await ctx.admin
    .from('list_shares')
    .update({ token_hash: await hashToken(token), token_enc: await verschluesselToken(token, secret) })
    .eq('id', share.id);
  if (error) return jsonRes({ error: 'Link konnte nicht erneuert werden.' }, 500, ctx.headers);
  return jsonRes({ success: true, link: zugangsLink(ctx.origin, 'link', token) }, 200, ctx.headers);
}

/**
 * Link eines Zugangs noch einmal, zum Kopieren. Code-Zugänge mit Klartext-Token und Link-Zugänge mit
 * token_enc sind abrufbar; ältere Link-Zugänge nur nach „Neuen Link erzeugen“ (409, `nichtAbrufbar`).
 */
async function linkHolen(ctx: StaffKontext, shareId: string, secret: string): Promise<Response> {
  const { data, error } = await ctx.admin
    .from('list_shares')
    .select('id, zugangsart, token, token_enc, token_hash, revoked_at')
    .eq('id', shareId)
    .maybeSingle();
  if (error) return jsonRes({ error: 'Fehler beim Laden.' }, 500, ctx.headers);
  if (!data || data.revoked_at) return jsonRes({ error: 'Zugang nicht gefunden.' }, 404, ctx.headers);
  const token = await abrufbarerToken(data, secret);
  if (!token) {
    return jsonRes({
      error: 'Dieser Link lässt sich nicht mehr anzeigen. Über „Neuen Link erzeugen“ gibt es einen neuen; der alte gilt dann nicht mehr.',
      nichtAbrufbar: true,
    }, 409, ctx.headers);
  }
  return jsonRes({ success: true, link: zugangsLink(ctx.origin, data.zugangsart, token) }, 200, ctx.headers);
}

/** Link-Zugang bekommt einen Code. Der Link bleibt (Hash), Gäste landen danach in der Code-Abfrage. */
async function addCode(ctx: StaffKontext, share: VerwaltZeile, secret: string): Promise<Response> {
  if (share.zugangsart !== 'link') return jsonRes({ error: 'Dieser Zugang hat schon einen Code.' }, 400, ctx.headers);
  const code = generateCode();
  const { error } = await ctx.admin
    .from('list_shares')
    .update({ zugangsart: 'code', code_hash: await hashCode('share-code', code, secret) })
    .eq('id', share.id)
    .eq('zugangsart', 'link');
  if (error) return jsonRes({ error: 'Code konnte nicht hinzugefügt werden.' }, 500, ctx.headers);
  return jsonRes({ success: true, code }, 200, ctx.headers);
}

async function revoke(ctx: StaffKontext, shareId: string): Promise<Response> {
  const { error } = await ctx.admin
    .from('list_shares')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', shareId);
  if (error) return jsonRes({ error: 'Widerruf fehlgeschlagen.' }, 500, ctx.headers);
  return jsonRes({ success: true }, 200, ctx.headers);
}

async function update(ctx: StaffKontext, share: VerwaltZeile): Promise<Response> {
  const { body, headers } = ctx;
  const patch: Record<string, unknown> = {};
  if (body.rechte !== undefined) {
    const rechte = String(body.rechte);
    const fehler = pruefeZugang(share.entity_type, share.zugangsart, rechte);
    if (fehler) return jsonRes({ error: fehler }, 400, headers);
    patch.rechte = rechte;
  }
  if (body.label !== undefined) patch.label = String(body.label).trim().slice(0, 80) || 'Zugang';
  if (body.expiresAt !== undefined) {
    if (body.expiresAt === null || body.expiresAt === '') patch.expires_at = null;
    else {
      const d = new Date(String(body.expiresAt));
      if (Number.isNaN(d.getTime())) return jsonRes({ error: 'Ungültiges Ablaufdatum.' }, 400, headers);
      patch.expires_at = d.toISOString();
    }
  }
  if (body.endsWithKampagne !== undefined) patch.ends_with_kampagne = Boolean(body.endsWithKampagne);
  if (body.emails !== undefined) {
    const emails = parseEmails(body.emails);
    const falsch = emails.find((email) => !EMAIL_REGEX.test(email) || email.length > 320);
    if (falsch) return jsonRes({ error: `Ungültige E-Mail-Adresse: ${falsch}` }, 400, headers);
    patch.empfaenger_emails = emails;
  }
  if (Object.keys(patch).length === 0) return jsonRes({ error: 'Keine Änderungen.' }, 400, headers);
  const { error } = await ctx.admin.from('list_shares').update(patch).eq('id', share.id);
  if (error) return jsonRes({ error: 'Aktualisierung fehlgeschlagen.' }, 500, headers);
  return jsonRes({ success: true }, 200, headers);
}

async function participants(ctx: StaffKontext, shareId: string): Promise<Response> {
  const { data, error } = await ctx.admin
    .from('share_participants')
    .select('id, name, first_seen_at, last_seen_at')
    .eq('share_id', shareId)
    .order('last_seen_at', { ascending: false });
  if (error) return jsonRes({ error: 'Teilnehmer konnten nicht geladen werden.' }, 500, ctx.headers);
  return jsonRes({ participants: data || [] }, 200, ctx.headers);
}

export async function handleVerwalten(ctx: StaffKontext): Promise<Response | null> {
  if (ctx.action === 'plan') return plan(ctx);
  if (!SHARE_AKTIONEN.includes(ctx.action)) return null;

  const shareId = String(ctx.body.shareId ?? '').trim();
  if (!istUuid(shareId)) return jsonRes({ error: 'Ungültige Zugangs-ID.' }, 400, ctx.headers);
  if (MIT_SECRET.includes(ctx.action) && !ctx.secret) {
    return jsonRes({ error: 'JWT_SECRET fehlt.' }, 500, ctx.headers);
  }

  if (ctx.action === 'revoke') return revoke(ctx, shareId);
  if (ctx.action === 'participants') return participants(ctx, shareId);
  if (ctx.action === 'resend') return resend(ctx, shareId);
  if (ctx.action === 'get_link') return linkHolen(ctx, shareId, ctx.secret!);

  const share = await ladeZeile(ctx, shareId);
  if (share instanceof Response) return share;
  if (ctx.action === 'rotate_code') return rotateCode(ctx, share, ctx.secret!);
  if (ctx.action === 'rotate_link') return rotateLink(ctx, share, ctx.secret!);
  if (ctx.action === 'add_code') return addCode(ctx, share, ctx.secret!);
  return update(ctx, share);
}
