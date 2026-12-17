// Staff-Aktionen create und send_account_links: Zugang anlegen, Listen-Links an Konten.

import { EMAIL_REGEX } from '../_shared/mail.ts';
import { teilenMail } from '../_shared/mail/index.ts';
import { classifyShareEmails } from '../_shared/share-recipients.ts';
import type { RecipientPlan } from '../_shared/share-recipients.ts';
import { generateCode, generateToken, hashCode, hashToken } from '../_shared/zugang/krypto.ts';
import { verschluesselToken } from '../_shared/zugang/linkSpeicher.ts';
import { istUuid, jsonRes } from '../_shared/zugang/http.ts';
import { LINK_RECHTE, pruefeZugang, ZUGANG_REGELN } from '../_shared/zugang/zugangsarten.ts';
import {
  ENTITY_CONFIG,
  zugangsLink,
  entityName,
  kampagneDisplayName,
  mailAccountLinks,
  parseEmails,
  scriptTitleList,
  sendInviteMails,
} from './support.ts';
import type { StaffKontext } from './support.ts';

function ungueltigeEmail(emails: string[]): string | null {
  return emails.find((email) => !EMAIL_REGEX.test(email) || email.length > 320) ?? null;
}

async function planOderFehler(ctx: StaffKontext, emails: string[], entityType: string, entityId: string): Promise<RecipientPlan | Response> {
  try {
    return await classifyShareEmails(ctx.admin, emails, entityType, entityId);
  } catch (err) {
    console.error('Empfänger-Aufteilung fehlgeschlagen:', err);
    return jsonRes({ error: 'Empfänger konnten nicht geprüft werden.' }, 500, ctx.headers);
  }
}

function skriptUmfang(raw: unknown, entityType: string, kampagneId: string | null): string | { error: string } {
  if (entityType !== 'skript') return 'einzeln';
  const scope = String(raw ?? 'einzeln');
  if (!['einzeln', 'kampagne'].includes(scope)) return { error: 'Ungültiger Skript-Umfang.' };
  if (scope === 'kampagne' && !kampagneId) return { error: 'Ohne Kampagne kann nur dieses Skript geteilt werden.' };
  return scope;
}

/**
 * Link-Zugang: Hash (für share-view) und verschlüsselter Token (für „Link kopieren“), kein Klartext.
 * Code-Zugang: Klartext-Token (für Link kopieren) und Code-Hash.
 */
async function zugangsDaten(zugangsart: string, secret: string) {
  const token = generateToken();
  if (zugangsart === 'link') {
    const felder = { token: null, token_hash: await hashToken(token), token_enc: await verschluesselToken(token, secret), code_hash: null };
    return { token, code: null, felder };
  }
  const code = generateCode();
  return { token, code, felder: { token, token_hash: null, code_hash: await hashCode('share-code', code, secret) } };
}

async function limitErreicht(ctx: StaffKontext, entityType: string, entityId: string): Promise<boolean> {
  const max = ZUGANG_REGELN[entityType]?.maxZugaenge;
  if (!max) return false;
  const { count, error } = await ctx.admin
    .from('list_shares')
    .select('id', { count: 'exact', head: true })
    .eq('entity_type', entityType)
    .eq('entity_id', entityId)
    .is('revoked_at', null);
  if (error) throw error;
  return (count ?? 0) >= max;
}

async function create(ctx: StaffKontext, secret: string): Promise<Response> {
  const { body, admin, headers, staff, origin } = ctx;
  const entityType = String(body.entityType ?? '');
  const entityId = String(body.entityId ?? '');
  const zugangsart = String(body.zugangsart ?? 'code');
  const rechte = zugangsart === 'link' ? LINK_RECHTE : String(body.rechte ?? 'ansehen');
  const label = String(body.label ?? '').trim().slice(0, 80) || 'Zugang';
  const message = String(body.message ?? '').trim().slice(0, 500);
  const emails = parseEmails(body.emails ?? body.email);
  const endsWithKampagne = Boolean(body.endsWithKampagne);

  const entityConfig = ENTITY_CONFIG[entityType];
  if (!entityConfig) return jsonRes({ error: 'Ungültiger Listen-Typ.' }, 400, headers);
  if (!istUuid(entityId)) return jsonRes({ error: 'Ungültige Listen-ID.' }, 400, headers);
  const regelFehler = pruefeZugang(entityType, zugangsart, rechte);
  if (regelFehler) return jsonRes({ error: regelFehler }, 400, headers);
  const falsch = ungueltigeEmail(emails);
  if (falsch) return jsonRes({ error: `Ungültige E-Mail-Adresse: ${falsch}` }, 400, headers);

  const info = await entityName(admin, entityType, entityId);
  if (!info) return jsonRes({ error: 'Liste nicht gefunden.' }, 404, headers);

  const plan = await planOderFehler(ctx, emails, entityType, entityId);
  if (plan instanceof Response) return plan;

  const skriptScope = skriptUmfang(body.skriptScope, entityType, info.kampagneId);
  if (typeof skriptScope !== 'string') return jsonRes(skriptScope, 400, headers);
  const allScripts = entityType === 'skript' && skriptScope === 'kampagne';

  let expiresAt: string | null = null;
  if (body.expiresAt) {
    const d = new Date(String(body.expiresAt));
    if (Number.isNaN(d.getTime())) return jsonRes({ error: 'Ungültiges Ablaufdatum.' }, 400, headers);
    expiresAt = d.toISOString();
  }

  const accountMail = () => mailAccountLinks({
    emails: plan.listLink,
    entityType,
    entityId,
    entityLabel: entityConfig.label,
    entityArticle: entityConfig.article,
    entityName: info.name,
    sharedByName: staff.name || 'Ihr Ansprechpartner',
    message,
    replyTo: staff.email,
    origin,
  });

  if (emails.length > 0 && plan.guest.length === 0) {
    const accountResult = await accountMail();
    if (plan.listLink.length > 0 && accountResult.error && accountResult.sent === 0) {
      return jsonRes({ error: accountResult.error, plan }, 502, headers);
    }
    return jsonRes({ success: true, link: null, code: null, shareId: null, mailed: accountResult.sent, plan }, 200, headers);
  }

  try {
    if (await limitErreicht(ctx, entityType, entityId)) {
      return jsonRes({ error: 'Für diese Auswahl gibt es schon einen Zugang.' }, 409, headers);
    }
  } catch (err) {
    console.error('Zugangs-Limit prüfen fehlgeschlagen:', err);
    return jsonRes({ error: 'Zugang konnte nicht angelegt werden.' }, 500, headers);
  }

  const { token, code, felder } = await zugangsDaten(zugangsart, secret);
  const { data: inserted, error: insertError } = await admin
    .from('list_shares')
    .insert({
      ...felder,
      zugangsart,
      entity_type: entityType,
      entity_id: entityId,
      rechte,
      label,
      expires_at: expiresAt,
      ends_with_kampagne: endsWithKampagne && Boolean(info.kampagneId),
      skript_scope: skriptScope,
      created_by: staff.id,
      empfaenger_emails: plan.guest,
    })
    .select('id')
    .single();
  if (insertError || !inserted) {
    console.error('list_shares insert error:', insertError);
    return jsonRes({ error: 'Zugang konnte nicht angelegt werden.' }, 500, headers);
  }

  const link = zugangsLink(origin, zugangsart, token);
  const paket = entityType === 'skript_paket';
  const mailName = (allScripts || paket)
    ? (await kampagneDisplayName(admin, info.kampagneId)) || info.name
    : info.name;

  const mailResult = await sendInviteMails({
    emails: plan.guest,
    replyTo: staff.email,
    mail: teilenMail({
      entityLabel: entityConfig.label,
      entityArticle: entityConfig.article,
      entityName: mailName,
      sharedByName: staff.name || 'Ihr Ansprechpartner',
      rechte,
      link,
      mitCode: zugangsart === 'code',
      message: message || undefined,
      allScripts: allScripts || paket,
      titles: paket ? scriptTitleList(body.scriptTitles) : undefined,
      basisUrl: origin,
    }),
  });
  const accountResult = await accountMail();

  if (plan.guest.length > 0 && mailResult.error && mailResult.sent === 0) {
    return jsonRes({ error: `Zugang angelegt, aber ${mailResult.error}`, link, code, shareId: inserted.id, plan }, 502, headers);
  }
  return jsonRes({
    success: true,
    zugangsart,
    link,
    code,
    shareId: inserted.id,
    mailed: mailResult.sent + accountResult.sent,
    plan,
  }, 200, headers);
}

async function sendAccountLinks(ctx: StaffKontext): Promise<Response> {
  const { body, admin, headers, staff, origin } = ctx;
  const entityType = String(body.entityType ?? '');
  const entityId = String(body.entityId ?? '');
  const entityConfig = ENTITY_CONFIG[entityType];
  if (!entityConfig) return jsonRes({ error: 'Ungültiger Listen-Typ.' }, 400, headers);
  if (!istUuid(entityId)) return jsonRes({ error: 'Ungültige Listen-ID.' }, 400, headers);
  const info = await entityName(admin, entityType, entityId);
  if (!info) return jsonRes({ error: 'Liste nicht gefunden.' }, 404, headers);

  const plan = await planOderFehler(ctx, parseEmails(body.emails ?? body.email), entityType, entityId);
  if (plan instanceof Response) return plan;
  const accountResult = await mailAccountLinks({
    emails: plan.listLink,
    entityType,
    entityId,
    entityLabel: entityConfig.label,
    entityArticle: entityConfig.article,
    entityName: info.name,
    sharedByName: staff.name || 'Ihr Ansprechpartner',
    message: String(body.message ?? '').trim().slice(0, 500),
    replyTo: staff.email,
    origin,
  });
  if (plan.listLink.length > 0 && accountResult.error && accountResult.sent === 0) {
    return jsonRes({ error: accountResult.error, plan }, 502, headers);
  }
  return jsonRes({ success: true, mailed: accountResult.sent, plan }, 200, headers);
}

export async function handleAnlegen(ctx: StaffKontext): Promise<Response | null> {
  if (ctx.action === 'create') {
    if (!ctx.secret) {
      return jsonRes({ error: 'Gast-Zugang nicht konfiguriert: JWT_SECRET fehlt als Secret.' }, 500, ctx.headers);
    }
    return create(ctx, ctx.secret);
  }
  if (ctx.action === 'send_account_links') return sendAccountLinks(ctx);
  return null;
}
