// Sitzungs-Token nach richtigem Code: gilt nur für diesen Zugang, trägt den genannten Namen.
// Ohne URL-Importe, damit vitest die Datei direkt laden kann.

import { b64url, fromB64url, hmac, timingSafeEqual } from '../_shared/zugang/krypto.ts';

export const SITZUNG_TTL_SEC = 60 * 60 * 24 * 30;

export async function signSitzung(zugangId: string, name: string, secret: string, jetzt = Date.now()): Promise<string> {
  const body = b64url(JSON.stringify({
    zid: zugangId,
    name,
    exp: Math.floor(jetzt / 1000) + SITZUNG_TTL_SEC,
  }));
  return `${body}.${await hmac(`dashboard-sitzung:${body}`, secret)}`;
}

export async function pruefeSitzung(
  sitzung: string,
  zugangId: string,
  secret: string,
  jetzt = Date.now(),
): Promise<{ name: string } | null> {
  const [body, sig] = String(sitzung || '').split('.');
  if (!body || !sig) return null;
  const expected = await hmac(`dashboard-sitzung:${body}`, secret);
  if (!timingSafeEqual(sig, expected)) return null;
  try {
    const claims = JSON.parse(fromB64url(body)) as { zid: string; name: string; exp: number };
    if (claims.zid !== zugangId) return null;
    if (!claims.exp || claims.exp * 1000 < jetzt) return null;
    return { name: String(claims.name || '') };
  } catch {
    return null;
  }
}
