// Eine Zeile einer geteilten Liste: nur die erlaubten Felder, Links nur https auf Instagram/TikTok.
// Ohne URL-Importe, damit vitest die Datei direkt laden kann.

export interface ProfilLink {
  handle: string;
  url: string;
}

export interface ListenZeile {
  name: string;
  instagram: ProfilLink | null;
  tiktok: ProfilLink | null;
  followerInstagram: number | null;
  followerTiktok: number | null;
  engagement: number | null;
  ort: string | null;
  branchen: string[];
}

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

function text(raw: unknown, max: number): string | null {
  const t = String(raw ?? '').trim();
  return t ? t.slice(0, max) : null;
}

export function zeileBereinigen(roh: Record<string, unknown>): ListenZeile {
  const instagram = profilLink(roh.instagram, 'instagram');
  const branchen = Array.isArray(roh.branchen)
    ? roh.branchen.map((b) => text(b, 60)).filter((b): b is string => Boolean(b)).slice(0, 10)
    : [];
  const follower = (raw: unknown) => {
    const n = zahl(raw);
    return n === null ? null : Math.round(n);
  };
  return {
    name: text(roh.name, 120) || (instagram ? `@${instagram.handle}` : 'Unbenannt'),
    instagram,
    tiktok: profilLink(roh.tiktok, 'tiktok'),
    followerInstagram: follower(roh.follower_instagram),
    followerTiktok: follower(roh.follower_tiktok),
    engagement: zahl(roh.engagement),
    ort: text(roh.ort, 120),
    branchen,
  };
}
