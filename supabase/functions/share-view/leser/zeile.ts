// Eine Zeile einer geteilten Liste: nur die Felder der sichtbaren Spalten, Links nur https auf
// Instagram/TikTok, Profilbilder nur https.
// Ohne URL-Importe, damit vitest die Datei direkt laden kann.

import { CASTING_SPALTEN, eigenenWert } from './spalten.ts';
import type { EigenerTyp } from './spalten.ts';

export interface ProfilLink {
  handle: string;
  url: string;
}

export interface ListenZeile {
  /** Nur bei Code-Gästen mit Recht „feedback“ (masterliste_gast_lesen), nie beim Link-Zugang. */
  id?: string;
  name: string;
  instagram: ProfilLink | null;
  tiktok: ProfilLink | null;
  followerInstagram: number | null;
  followerTiktok: number | null;
  engagement: number | null;
  ort: string | null;
  branchen: string[];
  profilbild: string | null;
  /** Nur Masterliste und nur, wenn das Team die Spalte eingeblendet hat. */
  art?: string[];
  sprachen?: string[];
  mail?: string | null;
  telefon?: string | null;
  /** Werte der eigenen Spalten „Für Kunden sichtbar“, je Spalten-ID. */
  eigene?: Record<string, string>;
}

/** Was von der Rohzeile übernommen wird. Ohne Angabe: die festen Spalten des Castings. */
export interface ZeilenAuswahl {
  spalten?: ReadonlySet<string>;
  eigene?: ReadonlyMap<string, EigenerTyp>;
}

const CASTING_AUSWAHL: ReadonlySet<string> = new Set(CASTING_SPALTEN);
const KEINE_EIGENEN: ReadonlyMap<string, EigenerTyp> = new Map();

interface Plattform {
  hosts: string[];
  handle: RegExp;
  url: (handle: string) => string;
  /** Erstes Pfadsegment einer Profil-URL → Handle. */
  ausPfad: (segment: string) => string;
}

const PLATTFORMEN: Record<'instagram' | 'tiktok', Plattform> = {
  instagram: {
    hosts: ['instagram.com', 'www.instagram.com', 'm.instagram.com'],
    handle: /^[a-z0-9._]{1,30}$/i,
    url: (handle) => `https://www.instagram.com/${handle}/`,
    ausPfad: (segment) => segment,
  },
  tiktok: {
    hosts: ['tiktok.com', 'www.tiktok.com', 'm.tiktok.com'],
    handle: /^[a-z0-9._]{2,24}$/i,
    url: (handle) => `https://www.tiktok.com/@${handle}`,
    ausPfad: (segment) => segment.replace(/^@/, ''),
  },
};

function handleAusUrl(raw: string, plattform: Plattform): string | null {
  let url: URL;
  try {
    url = new URL(raw.startsWith('http') ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!['https:', 'http:'].includes(url.protocol)) return null;
  if (!plattform.hosts.includes(url.hostname.toLowerCase())) return null;
  const segment = url.pathname.split('/').filter(Boolean)[0] || '';
  return plattform.ausPfad(segment);
}

/** Handle oder Profil-URL → normierter https-Link. Alles andere (fremde Hosts, javascript:, …) → null. */
export function profilLink(raw: unknown, art: 'instagram' | 'tiktok'): ProfilLink | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const plattform = PLATTFORMEN[art];
  const istUrl = /[/:]/.test(text) || text.includes('.com');
  const handle = istUrl ? handleAusUrl(text, plattform) : text.replace(/^@/, '');
  if (!handle || !plattform.handle.test(handle)) return null;
  return { handle: handle.toLowerCase(), url: plattform.url(handle.toLowerCase()) };
}

function zahl(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Profilbild: nur https, ohne Zugangsdaten in der URL. */
export function profilbildUrl(raw: unknown): string | null {
  const t = String(raw ?? '').trim();
  if (!t || t.length > 2048) return null;
  try {
    const url = new URL(t);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function zeilenId(raw: unknown): string | null {
  const t = String(raw ?? '').trim();
  return UUID.test(t) ? t.toLowerCase() : null;
}

function text(raw: unknown, max: number): string | null {
  const t = String(raw ?? '').trim();
  return t ? t.slice(0, max) : null;
}

function textListe(raw: unknown): string[] {
  return Array.isArray(raw)
    ? raw.map((b) => text(b, 60)).filter((b): b is string => Boolean(b)).slice(0, 10)
    : [];
}

/** E-Mail-Adresse, die als mailto:-Link taugt (keine Parameter, keine Anführungszeichen). */
export function mailAdresse(raw: unknown): string | null {
  const t = String(raw ?? '').trim();
  return t.length <= 254 && /^[^\s@<>"()\\,;:?#%]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(t) ? t : null;
}

function eigeneWerte(raw: unknown, eigene: ReadonlyMap<string, EigenerTyp>): Record<string, string> {
  const quelle = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
  const werte: Record<string, string> = {};
  for (const [id, typ] of eigene) {
    const wert = eigenenWert(typ, quelle[id]);
    if (wert !== null) werte[id] = wert;
  }
  return werte;
}

/**
 * mitId nur für Code-Gäste der Masterliste; der Link-Zugang gibt nie eine ID heraus.
 * Felder ausgeblendeter Spalten kommen nie durch, auch wenn die Rohzeile sie trägt.
 */
export function zeileBereinigen(
  roh: Record<string, unknown>,
  mitId = false,
  { spalten = CASTING_AUSWAHL, eigene = KEINE_EIGENEN }: ZeilenAuswahl = {},
): ListenZeile {
  const sichtbar = (spalte: string) => spalten.has(spalte);
  const instagram = sichtbar('ml-col-ig') ? profilLink(roh.instagram, 'instagram') : null;
  const follower = (spalte: string, raw: unknown) => {
    const n = sichtbar(spalte) ? zahl(raw) : null;
    return n === null ? null : Math.round(n);
  };
  const id = mitId ? zeilenId(roh.id) : null;
  return {
    ...(id ? { id } : {}),
    name: text(roh.name, 120) || (instagram ? `@${instagram.handle}` : 'Unbenannt'),
    instagram,
    tiktok: sichtbar('ml-col-tt') ? profilLink(roh.tiktok, 'tiktok') : null,
    followerInstagram: follower('ml-col-follower-ig', roh.follower_instagram),
    followerTiktok: follower('ml-col-follower-tt', roh.follower_tiktok),
    engagement: sichtbar('ml-col-engagement') ? zahl(roh.engagement) : null,
    ort: sichtbar('ml-col-ort') ? text(roh.ort, 120) : null,
    branchen: sichtbar('ml-col-branchen') ? textListe(roh.branchen) : [],
    profilbild: profilbildUrl(roh.profilbild),
    ...(sichtbar('ml-col-art') ? { art: textListe(roh.art) } : {}),
    ...(sichtbar('ml-col-sprachen') ? { sprachen: textListe(roh.sprachen) } : {}),
    ...(sichtbar('ml-col-mail') ? { mail: mailAdresse(roh.mail) } : {}),
    ...(sichtbar('ml-col-telefon') ? { telefon: text(roh.telefon, 40) } : {}),
    ...(eigene.size ? { eigene: eigeneWerte(roh.eigene, eigene) } : {}),
  };
}
