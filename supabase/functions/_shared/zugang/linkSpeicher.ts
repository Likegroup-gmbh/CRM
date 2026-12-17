// Link-Token eines Zugangs verschlüsselt ablegen, damit „Link kopieren“ auch nach dem Versand geht.
// AES-256-GCM; der Schlüssel entsteht aus dem Server-Secret der Edge Function und liegt nie in der DB.
// Ohne URL-Importe, damit vitest die Datei direkt laden kann.

import { hashToken, timingSafeEqual } from './krypto.ts';

const VERSION = 'v1';

function zuBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function ausBase64Url(wert: string): Uint8Array {
  const pad = wert.length % 4 === 0 ? '' : '='.repeat(4 - (wert.length % 4));
  const bin = atob(wert.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function schluessel(secret: string): Promise<CryptoKey> {
  const roh = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`share-link-key:${secret}`));
  return crypto.subtle.importKey('raw', roh, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

/** `v1.<iv>.<ciphertext>`; jeder Aufruf bekommt einen frischen IV. */
export async function verschluesselToken(token: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(secret), new TextEncoder().encode(token));
  return `${VERSION}.${zuBase64Url(iv)}.${zuBase64Url(new Uint8Array(cipher))}`;
}

/** null bei fremdem Format, falschem Secret oder verändertem Text. */
export async function entschluesselToken(gespeichert: string | null | undefined, secret: string): Promise<string | null> {
  const [version, iv, cipher] = String(gespeichert ?? '').split('.');
  if (version !== VERSION || !iv || !cipher) return null;
  try {
    const klar = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ausBase64Url(iv) },
      await schluessel(secret),
      ausBase64Url(cipher),
    );
    return new TextDecoder().decode(klar);
  } catch {
    return null;
  }
}

/**
 * Der Link-Token eines Zugangs, wenn er abrufbar ist: der Klartext-Token (Code-Zugang) oder der entschlüsselte.
 * Der entschlüsselte muss zum gespeicherten Hash passen, sonst gilt er als nicht abrufbar.
 */
export async function abrufbarerToken(
  zeile: { token: string | null; token_enc: string | null; token_hash: string | null },
  secret: string | null | undefined,
): Promise<string | null> {
  if (zeile.token) return zeile.token;
  if (!zeile.token_enc || !zeile.token_hash || !secret) return null;
  const token = await entschluesselToken(zeile.token_enc, secret);
  if (!token) return null;
  return timingSafeEqual(await hashToken(token), zeile.token_hash) ? token : null;
}
