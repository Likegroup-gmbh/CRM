/**
 * creator-dashboard — Dashboard-Zugang per Link + Code ohne Konto (ADR 0105). Nur Router.
 *
 * Staff-JWT:
 *  - freischalten.ts: status, freischalten (legt bei Bedarf den Zugang an, optional Mail), sperren
 *  - zugangVerwalten.ts: zugangAnlegen (ohne Kooperation), neuerCode, widerrufen
 * Öffentlich:
 *  - oeffentlich.ts: resolve (Kopfdaten), verify (token + code [+ name] → Sitzung, 30 Tage, rate-limitiert)
 *  - lesen.ts:       uebersicht, kooperation (Kopf, Tabs, Briefing), vertrag (mit Sitzung)
 *  - konzepte.ts:    konzepte (Einreichungen über die Konzept-Einladung des Casting-Eintrags), konzeptEinreichen
 *  - skripte.ts:     skripte (freigegebene Skripte, Rückfragen der Kooperation), skriptRueckfrage
 *  - videos.ts:      videos (Content-Stücke mit Zustand, Abgaben, Rückmeldungen, Rohmaterial)
 *  - insights.ts:    insights (Content-Stücke mit Post-Zustand; Speichern über Netlify dashboard-insights)
 *  - rechnungen.ts:  rechnungen (Sperre, Angaben, Liste), rechnungKontext (für Netlify: Lesen, Einreichen)
 *  - zugriff.ts:     zugriff (für Netlify-Upload und -Download: geprüfte Kooperation, Vertrag)
 *  - meineDaten.ts:  meineDaten, meineDatenSpeichern (Stammdaten, schreibt das Änderungsprotokoll)
 *
 * Das Dashboard liest nie direkt aus Tabellen. Alles läuft hier mit Service Role,
 * nach Code- und Sitzungsprüfung, und nur für Creator, die der Zugang sieht.
 *
 * Ops: JWT_SECRET (oder SUPABASE_JWT_SECRET / GUEST_JWT_SECRET) muss als Secret gesetzt sein.
 * Optional: RESEND_API_KEY, SHARE_FROM_EMAIL, APP_BASE_URL.
 */

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, jsonRes } from '../_shared/zugang/http.ts';
import { jwtSecret, requireStaff } from '../_shared/zugang/staff.ts';
import { ladeZugang } from './daten.ts';
import type { DashboardKontext } from './daten.ts';
import { kooperationAktion } from './freischalten.ts';
import { merkeBesuch, resolveZugang, verifyZugang } from './oeffentlich.ts';
import { ZUGANG_AKTIONEN, zugangAktion } from './zugangVerwalten.ts';
import { konzeptEinreichen, konzepte } from './konzepte.ts';
import { kooperation, uebersicht, vertrag } from './lesen.ts';
import { rechnungen, rechnungKontext } from './rechnungen.ts';
import { pruefeSitzung } from './sitzung.ts';
import { skriptRueckfrage, skripte } from './skripte.ts';
import { videos } from './videos.ts';
import { insights } from './insights.ts';
import { zugriff } from './zugriff.ts';
import { meineDaten, meineDatenSpeichern } from './meineDaten.ts';

const STAFF_AKTIONEN = ['status', 'freischalten', 'sperren', ...ZUGANG_AKTIONEN];

async function staffAktion(ctx: DashboardKontext): Promise<Response> {
  const { headers, secret } = ctx;
  if (!secret) return jsonRes({ error: 'JWT_SECRET fehlt als Secret.' }, 500, headers);
  const auth = await requireStaff(ctx.admin, ctx.req, 'Nur Mitarbeiter können Dashboard-Zugänge verwalten.');
  if ('error' in auth) return jsonRes({ error: auth.error }, auth.status, headers);
  const staffCtx = { ...ctx, secret, staff: auth.staff };
  return ZUGANG_AKTIONEN.includes(ctx.action) ? zugangAktion(staffCtx) : kooperationAktion(staffCtx);
}

async function oeffentlicheAktion(ctx: DashboardKontext): Promise<Response> {
  const { admin, headers, secret, action } = ctx;
  const zugang = await ladeZugang(admin, String(ctx.body.token ?? '').trim());
  if (!zugang) return jsonRes({ valid: false, error: 'Dieser Link ist ungültig.', ungueltig: true }, 404, headers);
  if (zugang.revoked_at) {
    return jsonRes({ valid: false, error: 'Dieser Zugang wurde widerrufen.', widerrufen: true }, 403, headers);
  }

  if (action === 'resolve') return resolveZugang(ctx, zugang);
  if (!secret) return jsonRes({ error: 'Das Dashboard ist nicht konfiguriert: JWT_SECRET fehlt.' }, 500, headers);
  if (action === 'verify') return verifyZugang(ctx, zugang, secret);

  const sitzung = await pruefeSitzung(String(ctx.body.sitzung ?? ''), zugang.id, secret);
  if (!sitzung) {
    return jsonRes({ error: 'Die Sitzung ist abgelaufen. Bitte den Code erneut eingeben.', sitzungAbgelaufen: true }, 401, headers);
  }
  if (action === 'uebersicht') {
    await merkeBesuch(ctx, zugang.id, sitzung.name);
    return uebersicht(ctx, zugang, sitzung.name);
  }
  if (action === 'kooperation') return kooperation(ctx, zugang);
  if (action === 'vertrag') return vertrag(ctx, zugang);
  if (action === 'konzepte') return konzepte(ctx, zugang);
  if (action === 'konzeptEinreichen') return konzeptEinreichen(ctx, zugang, sitzung.name);
  if (action === 'skripte') return skripte(ctx, zugang);
  if (action === 'skriptRueckfrage') return skriptRueckfrage(ctx, zugang, sitzung.name);
  if (action === 'videos') return videos(ctx, zugang);
  if (action === 'insights') return insights(ctx, zugang);
  if (action === 'rechnungen') return rechnungen(ctx, zugang);
  if (action === 'rechnungKontext') return rechnungKontext(ctx, zugang, sitzung.name);
  if (action === 'zugriff') return zugriff(ctx, zugang, sitzung.name);
  if (action === 'meineDaten') return meineDaten(ctx, zugang);
  if (action === 'meineDatenSpeichern') return meineDatenSpeichern(ctx, zugang, sitzung.name);
  return jsonRes({ error: 'Unbekannte Action.' }, 400, headers);
}

serve(async (req: Request) => {
  const headers = corsHeaders(req);
  if (req.method === 'OPTIONS') return new Response('ok', { status: 200, headers });
  if (req.method !== 'POST') return jsonRes({ error: 'Method Not Allowed' }, 405, headers);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonRes({ error: 'Ungültiger JSON-Body.' }, 400, headers);
  }

  const ctx: DashboardKontext = {
    req,
    body,
    admin: createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    }),
    headers,
    action: String(body.action ?? ''),
    secret: jwtSecret(),
    origin: Deno.env.get('APP_BASE_URL') || req.headers.get('origin') || '',
  };

  return STAFF_AKTIONEN.includes(ctx.action) ? staffAktion(ctx) : oeffentlicheAktion(ctx);
});
