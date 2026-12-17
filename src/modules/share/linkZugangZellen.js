// Zellen der Gast-Tabelle (Link-Zugang und Code-Gäste), nur lesen.
// Die Zeilen kommen bereits gekürzt aus share-view (Leser). Links und Adressen werden hier
// trotzdem noch einmal geprüft, bevor ein href entsteht.

import { escapeHtml } from '../../core/format.js';
import { renderTableAvatar } from '../../core/format/tableIdentity.js';
import { formatFollowerShort } from '../creator/creatorProfil.js';
import { mailAdresse } from '../../../supabase/functions/share-view/leser/zeile.ts';

const PROFIL_HOSTS = new Set(['www.instagram.com', 'www.tiktok.com']);
const LINK_ATTR = 'target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer"';

export const LEER = '<span class="link-zugang__leer">–</span>';

/** Nur https-Links auf die beiden Profil-Hosts, sonst null. */
export function sichereProfilUrl(url) {
  try {
    const u = new URL(String(url || ''));
    return u.protocol === 'https:' && PROFIL_HOSTS.has(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** Nur http(s) ohne Zugangsdaten, sonst null. */
export function sichereWebUrl(url) {
  try {
    const u = new URL(String(url || ''));
    return (u.protocol === 'https:' || u.protocol === 'http:') && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

export function profilHtml(profil, follower) {
  const zahl = formatFollowerShort(follower);
  const url = sichereProfilUrl(profil?.url);
  const zahlHtml = zahl ? `<span class="link-zugang__zahl">${escapeHtml(zahl)}</span>` : '';
  if (!url) return zahlHtml || LEER;
  return `<a class="link-zugang__profil" href="${escapeHtml(url)}" ${LINK_ATTR}>@${escapeHtml(profil.handle)}</a>${zahlHtml}`;
}

export function nameHtml(zeile) {
  const name = zeile.name || 'Creator';
  return `
    <div class="link-zugang__identitaet">
      ${renderTableAvatar({ url: zeile.profilbild, name })}
      <span class="link-zugang__name-text">${escapeHtml(name)}</span>
    </div>`;
}

export function textHtml(wert) {
  return wert ? `<span class="link-zugang__text">${escapeHtml(wert)}</span>` : LEER;
}

export function tagsHtml(namen) {
  const liste = (namen || []).slice(0, 3);
  return liste.length
    ? `<div class="link-zugang__tags">${liste.map((n) => `<span class="link-zugang__tag">${escapeHtml(n)}</span>`).join('')}</div>`
    : LEER;
}

function linkHtml(href, text) {
  return `<div class="link-zugang__plattform"><a class="link-zugang__profil" href="${escapeHtml(href)}" ${LINK_ATTR}>${escapeHtml(text)}</a></div>`;
}

export function mailHtml(mail) {
  const adresse = mailAdresse(mail);
  return adresse ? linkHtml(`mailto:${adresse}`, adresse) : LEER;
}

function datumText(iso) {
  const datum = new Date(`${iso}T00:00:00`);
  return Number.isNaN(datum.getTime())
    ? ''
    : datum.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Wert einer eigenen Spalte, je Typ. Der Wert ist schon geprüft (Leser), Links werden noch einmal geprüft. */
export function eigenerWertHtml(typ, wert) {
  if (wert === undefined || wert === null || wert === '') return LEER;
  switch (typ) {
    case 'link': {
      const url = sichereWebUrl(wert);
      return url ? linkHtml(url, new URL(url).hostname.replace(/^www\./, '')) : LEER;
    }
    case 'date':
      return textHtml(datumText(wert));
    case 'boolean':
      return textHtml(wert === 'true' ? 'Ja' : 'Nein');
    default:
      return `<span class="link-zugang__text" title="${escapeHtml(wert)}">${escapeHtml(wert)}</span>`;
  }
}
